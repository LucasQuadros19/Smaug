import uuid
from datetime import date
from decimal import Decimal

from flask import Blueprint, g, jsonify, request
from sqlalchemy import func, or_
from sqlalchemy.orm import joinedload

from app.extensions import db
from app.models.account import Account
from app.models.category import Category
from app.models.month_leftover import MonthLeftover
from app.models.transaction import TRANSACTION_TYPES, Transaction
from app.services.balance_service import brl_amount
from app.services.history_service import ANALYTICS_GRANULARITIES, get_analytics
from app.user_settings import merged as merged_settings
from app.utils.pagination import paginate
from app.utils.parse import find, iso_date, money, position_error, text

transactions_bp = Blueprint("transactions", __name__)

# O que mexe no dinheiro. Num lançamento gerado por outra tela, mudar isso
# desencontra o caixa do registro de origem; descrição, categoria e nota podem.
_MONEY_FIELDS = ("account_id", "amount", "type", "date", "playlist_id")


_KEEP = "Descrição, categoria e observação dá para mudar aqui mesmo."


def _generated_by(transaction_id):
    """Se o lançamento foi criado por outra tela, a explicação de onde mudar. None se foi digitado."""
    from app.models.loan import Loan, LoanRepayment
    from app.models.market import MarketTrade

    repayment = LoanRepayment.query.filter(
        (LoanRepayment.transaction_id == transaction_id)
        | (LoanRepayment.partner_transaction_id == transaction_id)
    ).first()
    if repayment:
        who = repayment.loan.borrower
        return (
            f"Esse lançamento é o recebimento do empréstimo de {who}: mudar só aqui deixaria o empréstimo "
            f"com outro valor. Para corrigir o valor ou apagar, vá em Empréstimos, no card de {who}, em "
            "Histórico, clique em \"desfazer\" nesse recebimento e registre de novo com o valor certo "
            f"(se houver passos depois dele, desfaça do mais recente para trás). {_KEEP}"
        )
    trade = MarketTrade.query.filter_by(transaction_id=transaction_id).first()
    if trade:
        return (
            f"Esse lançamento é a {'compra' if trade.side == 'buy' else 'venda'} de {trade.symbol.code} no Mercado. "
            f"Para corrigir ou apagar, vá em Mercado, abra {trade.symbol.code}, apague o registro e lance de novo. {_KEEP}"
        )
    loan = Loan.query.filter_by(transaction_id=transaction_id).first()
    if loan:
        return (
            f"Esse lançamento é a saída do empréstimo de {loan.borrower}. Para mudar o valor ou a conta, edite o "
            f"empréstimo em Empréstimos (\"O dinheiro saiu de qual conta\"). {_KEEP}"
        )
    return None


def _transfer_lock(transaction):
    if transaction.transfer_group is None:
        return None
    return (
        "Esse lançamento é parte de uma transferência (ou de um Aportei/Vendi da planilha): mudar o valor só aqui "
        f"desencontraria as duas pontas. Para corrigir, apague (as duas pontas saem juntas) e lance de novo. {_KEEP}"
    )


def _mark_origins(items):
    """Marca os lançamentos criados por outra tela: a tela mostra de onde vieram e manda corrigir por lá.

    Três consultas para a página inteira, não uma por linha.
    """
    from app.models.loan import Loan, LoanRepayment
    from app.models.market import MarketTrade

    ids = [item["id"] for item in items]
    origins = {}
    for repayment in LoanRepayment.query.filter(
        LoanRepayment.transaction_id.in_(ids) | LoanRepayment.partner_transaction_id.in_(ids)
    ):
        who = repayment.loan.borrower
        origins[repayment.transaction_id] = {
            "kind": "loan", "label": f"do empréstimo de {who}", "link": "/emprestimos",
            "undo": f"Desfaz esse recebimento no empréstimo de {who}: se ele teve mais de uma parte (juros, retorno, "
                    "multa, repasse), todas saem juntas e o empréstimo volta ao que era antes.",
        }
        origins[repayment.partner_transaction_id] = {
            "kind": "loan", "label": f"do empréstimo de {who}", "link": "/emprestimos",
            "undo": f"O repasse aos sócios do empréstimo de {who} volta a ficar pendente.",
        }
    for loan in Loan.query.filter(Loan.transaction_id.in_(ids)):
        origins[loan.transaction_id] = {
            "kind": "loan", "label": f"saída do empréstimo de {loan.borrower}", "link": "/emprestimos",
            "undo": f"O empréstimo de {loan.borrower} continua, só deixa de ter a saída no caixa.",
        }
    for trade in MarketTrade.query.filter(MarketTrade.transaction_id.in_(ids)):
        origins[trade.transaction_id] = {
            "kind": "market", "label": f"do Mercado ({trade.symbol.code})", "link": "/mercado",
            "undo": f"Apaga também a {'compra' if trade.side == 'buy' else 'venda'} de {trade.symbol.code} no Mercado.",
        }
    for item in items:
        item["origin"] = origins.get(item["id"])


def _eager():
    """to_dict() lê categoria, conta e playlist — sem isso são 3 queries por linha."""
    return (
        joinedload(Transaction.category),
        joinedload(Transaction.account),
        joinedload(Transaction.playlist),
    )


def _apply_filters(query):
    account_id = request.args.get("account_id", type=int)
    if account_id:
        query = query.filter(Transaction.account_id == account_id)

    category_id = request.args.get("category_id", type=int)
    if category_id:
        query = query.filter(Transaction.category_id == category_id)

    playlist_id = request.args.get("playlist_id", type=int)
    if playlist_id:
        query = query.filter(Transaction.playlist_id == playlist_id)

    tx_type = request.args.get("type")
    if tx_type:
        query = query.filter(Transaction.type == tx_type)

    start_date = request.args.get("start_date")
    if start_date:
        query = query.filter(Transaction.date >= date.fromisoformat(start_date))

    end_date = request.args.get("end_date")
    if end_date:
        query = query.filter(Transaction.date <= date.fromisoformat(end_date))

    search = request.args.get("search")
    if search:
        query = query.filter(Transaction.description.ilike(f"%{search}%"))

    # "caixa" = gasto/receita de verdade. "transfers" = movimentação de
    # patrimônio (marcada com playlist/ativo), que não é ganho nem perda.
    scope = request.args.get("scope")
    if scope == "cash":
        query = query.filter(Transaction.playlist_id.is_(None), Transaction.transfer_group.is_(None))
    elif scope == "transfers":
        query = query.filter(or_(Transaction.playlist_id.isnot(None), Transaction.transfer_group.isnot(None)))

    return query


@transactions_bp.get("")
def list_transactions():
    query = _apply_filters(Transaction.query).options(*_eager())
    query = query.order_by(Transaction.date.desc(), Transaction.id.desc())

    result = paginate(query, lambda t: t.to_dict())
    _mark_origins(result["items"])

    # Totais de TODAS as linhas do filtro, não só da página — senão o resumo
    # da tela mudaria conforme você navega.
    linked = Transaction.playlist_id.isnot(None)
    totals = {"income": 0.0, "expense": 0.0, "transfers": 0.0}
    for tx_type, in_playlist, total in (
        _apply_filters(db.session.query(Transaction.type, linked, func.sum(brl_amount())))
        .group_by(Transaction.type, linked)
        .all()
    ):
        totals[tx_type] += float(total or 0)
        if in_playlist:
            totals["transfers"] += float(total or 0) if tx_type == "income" else -float(total or 0)
    result["totals"] = totals

    # Gasto por categoria dentro do filtro atual — permite ver "quanto foi em
    # alimentação neste período" sem precisar somar à mão.
    rows = (
        _apply_filters(
            db.session.query(
                Category.id,
                Category.name,
                Category.icon,
                Category.color,
                func.sum(brl_amount()).label("total"),
                func.count(Transaction.id).label("count"),
            ).outerjoin(Category, Transaction.category_id == Category.id)
        )
        .filter(Transaction.type == "expense")
        .group_by(Category.id, Category.name, Category.icon, Category.color)
        .order_by(func.sum(brl_amount()).desc())
        .all()
    )
    result["by_category"] = [
        {
            "category_id": r.id,
            "name": r.name or "Sem categoria",
            "icon": r.icon or "—",
            "color": r.color or "#64748b",
            "total": float(r.total or 0),
            "count": r.count,
        }
        for r in rows
    ]
    return jsonify(result)


@transactions_bp.get("/analytics")
def analytics():
    granularity = request.args.get("granularity", "month")
    if granularity not in ANALYTICS_GRANULARITIES:
        return jsonify({"error": f"granularity deve ser um de {ANALYTICS_GRANULARITIES}"}), 400
    try:
        reference = date.fromisoformat(request.args.get("ref") or date.today().isoformat())
    except ValueError:
        return jsonify({"error": "ref deve ser uma data AAAA-MM-DD"}), 400
    if not date(1990, 1, 1) <= reference <= date(2100, 12, 31):
        return jsonify({"error": "ref fora do intervalo"}), 400
    # A tela manda o dia junto: ao trocar, o pedido não chega antes de a configuração salvar.
    start_day = request.args.get("month_start", type=int) or merged_settings(g.user.settings)["month_start_day"]
    if not 1 <= start_day <= 28:
        return jsonify({"error": "month_start deve ser de 1 a 28"}), 400
    # Período escolhido por data: os dois juntos, do mais antigo para o mais novo.
    start = iso_date(request.args.get("start"), "start", required=False)
    end = iso_date(request.args.get("end"), "end", required=False)
    if bool(start) != bool(end) or (start and not date(1990, 1, 1) <= start <= end <= date(2100, 12, 31)):
        return jsonify({"error": "Escolha as duas datas, a primeira antes da segunda"}), 400
    try:
        return jsonify(get_analytics(reference, granularity, start_day, start, end))
    except ValueError as error:
        return jsonify({"error": str(error)}), 400


@transactions_bp.put("/leftovers/<month>")
def set_leftover(month):
    """A sobra do mês que você digitou. `amount` vazio apaga."""
    try:
        first_day = date.fromisoformat(f"{month}-01")
    except ValueError:
        return jsonify({"error": "Mês deve ser AAAA-MM"}), 400
    if not date(1990, 1, 1) <= first_day <= date(2100, 12, 1):
        return jsonify({"error": "Mês fora do intervalo"}), 400
    amount = money((request.get_json(silent=True) or {}).get("amount"), "a sobra", allow_zero=True,
                   allow_negative=True, required=False)
    leftover = MonthLeftover.query.filter_by(month=first_day).first()
    if amount is None:
        if leftover:
            db.session.delete(leftover)
    elif leftover:
        leftover.amount = amount
    else:
        db.session.add(MonthLeftover(month=first_day, amount=amount))
    db.session.commit()
    return "", 204


def _money_text(value, currency):
    """"R$ 5,80", "USD 20,00"; cotação pequena (guarani, iene) com mais casas."""
    places = 2 if value == 0 or abs(value) >= Decimal("0.1") else 6
    number = f"{value:,.{places}f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"R$ {number}" if currency == "BRL" else f"{currency} {number}"


@transactions_bp.post("/transfer")
def transfer_between_accounts():
    """Passa dinheiro de uma conta para outra (Pix → Dinheiro) ou troca de moeda (Pix → Dólar, Dólar → Euro).

    Não é ganho nem gasto: as duas pontas ficam ligadas e saem juntas ao apagar. Em moedas diferentes,
    `amount` é o que saiu (moeda da origem) e `received` o que entrou (moeda do destino): a cotação que
    você pagou fica na descrição e nas duas pontas, como histórico.
    """
    from app.services.rates import rate

    data = request.get_json(silent=True) or {}
    origin = find(Account, data.get("from_account_id"))
    target = find(Account, data.get("to_account_id"))
    if not origin or not target:
        return jsonify({"error": "Escolha a conta de onde sai e a conta para onde vai"}), 400
    if origin.id == target.id:
        return jsonify({"error": "Escolha duas contas diferentes"}), 400
    amount = money(data.get("amount"), "o valor")
    when = iso_date(data.get("date"), "date", required=False) or date.today()
    typed = text(data.get("description"), "description")
    notes = text(data.get("notes"), "notes") or None

    if origin.currency == target.currency:
        received = amount
        description = typed or f"Transferência: {origin.name} → {target.name}"
        # Mesma moeda: a cotação do dia (se não for real) entra sozinha nas duas pontas.
        rates = (None, None)
    else:
        received = money(data.get("received"), "quanto entrou")
        origin_rate = rate(origin.currency)
        if origin_rate is None or rate(target.currency) is None:
            return jsonify({"error": "Sem cotação agora — confira a internet"}), 400
        # O que a troca valeu em reais: o lado em reais manda; entre duas moedas de fora, a cotação de agora da origem.
        in_brl = amount if origin.currency == "BRL" else received if target.currency == "BRL" else amount * origin_rate
        rates = (
            None if origin.currency == "BRL" else in_brl / amount,
            None if target.currency == "BRL" else in_brl / received,
        )
        paid = amount / received
        market = rate(target.currency) / origin_rate
        details = (
            f"{_money_text(received, target.currency)} a {_money_text(paid, origin.currency)} cada"
            + (
                f" (cotação do dia {_money_text(market, origin.currency)})"
                if _money_text(market, origin.currency) != _money_text(paid, origin.currency)
                else ""
            )
            + f" · total {_money_text(amount, origin.currency)}"
        )
        description = f"{typed} · {details}" if typed else f"Câmbio {origin.name} → {target.name}: {details}"

    group = uuid.uuid4()
    for account, tx_type, value, quote in ((origin, "expense", amount, rates[0]), (target, "income", received, rates[1])):
        db.session.add(Transaction(
            account_id=account.id, description=description[:200], amount=value, type=tx_type, date=when,
            notes=notes, transfer_group=group, rate=quote,
        ))
    db.session.commit()
    return jsonify({"from_account_id": origin.id, "to_account_id": target.id, "amount": float(amount),
                    "received": float(received), "description": description[:200]}), 201


@transactions_bp.post("")
def create_transaction():
    data = request.get_json(silent=True) or {}

    description = text(data.get("description"), "description")
    if not description:
        return jsonify({"error": "O campo 'description' é obrigatório"}), 400

    account_id = data.get("account_id")
    if not account_id or not find(Account, account_id):
        return jsonify({"error": "account_id inválido"}), 400

    tx_type = data.get("type")
    if tx_type not in TRANSACTION_TYPES:
        return jsonify({"error": f"type deve ser um de {TRANSACTION_TYPES}"}), 400

    amount = money(data.get("amount"), "amount")
    when = iso_date(data.get("date"), "date")
    if error := position_error(data.get("playlist_id")):
        return jsonify({"error": error}), 400

    transaction = Transaction(
        description=description,
        account_id=account_id,
        category_id=data.get("category_id"),
        playlist_id=data.get("playlist_id"),
        amount=amount,
        type=tx_type,
        date=when,
        notes=data.get("notes"),
    )
    db.session.add(transaction)
    db.session.commit()
    return jsonify(transaction.to_dict()), 201


@transactions_bp.put("/<int:transaction_id>")
def update_transaction(transaction_id):
    transaction = db.get_or_404(Transaction, transaction_id)
    data = request.get_json(silent=True) or {}
    before = [getattr(transaction, field) for field in _MONEY_FIELDS]

    if "description" in data:
        description = text(data.get("description"), "description")
        if not description:
            return jsonify({"error": "O campo 'description' não pode ser vazio"}), 400
        transaction.description = description
    # A saída forçada da planilha não tem conta: editar a descrição não obriga a escolher uma.
    if "account_id" in data and data["account_id"] != transaction.account_id:
        if not find(Account, data["account_id"]):
            return jsonify({"error": "account_id inválido"}), 400
        transaction.account_id = data["account_id"]
    if "category_id" in data:
        transaction.category_id = data["category_id"]
    if "playlist_id" in data and data["playlist_id"] != transaction.playlist_id:
        if error := position_error(data["playlist_id"]):
            return jsonify({"error": error}), 400
        transaction.playlist_id = data["playlist_id"] or None
    if "type" in data:
        if data["type"] not in TRANSACTION_TYPES:
            return jsonify({"error": f"type deve ser um de {TRANSACTION_TYPES}"}), 400
        transaction.type = data["type"]
    if "amount" in data:
        transaction.amount = money(data["amount"], "amount")
    if "date" in data:
        transaction.date = iso_date(data["date"], "date")
    if "notes" in data:
        transaction.notes = data["notes"]

    if [getattr(transaction, field) for field in _MONEY_FIELDS] != before:
        origin = _generated_by(transaction_id) or _transfer_lock(transaction)
        if origin:
            db.session.rollback()
            return jsonify({"error": origin}), 400

    db.session.commit()
    return jsonify(transaction.to_dict())


@transactions_bp.delete("/<int:transaction_id>")
def delete_transaction(transaction_id):
    from app.models.market import MarketTrade
    from app.routes.loans import undo_from_cash
    from app.routes.market import remove_trade

    transaction = db.get_or_404(Transaction, transaction_id)

    trade = MarketTrade.query.filter_by(transaction_id=transaction_id).first()
    if trade:
        remove_trade(trade)
    elif not undo_from_cash(transaction_id):
        # Uma ponta sozinha deixaria o dinheiro sumir de um lado e aparecer no outro.
        if transaction.transfer_group is not None:
            Transaction.query.filter_by(transfer_group=transaction.transfer_group).delete()
        else:
            db.session.delete(transaction)
    db.session.commit()
    return "", 204
