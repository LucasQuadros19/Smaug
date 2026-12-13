
from sqlalchemy import event, inspect
from sqlalchemy.orm import Session
from werkzeug.exceptions import BadRequest

from app.extensions import db, utcnow
from app.tenancy import Owned

TRANSACTION_TYPES = ("income", "expense")


class Transaction(Owned, db.Model):
    __tablename__ = "transactions"

    id = db.Column(db.Integer, primary_key=True)
    # Vazio só na saída forçada da planilha: o ativo zera sem dinheiro entrar em conta nenhuma.
    account_id = db.Column(db.Integer, db.ForeignKey("accounts.id"), nullable=True)
    category_id = db.Column(db.Integer, db.ForeignKey("categories.id"), nullable=True)
    playlist_id = db.Column(db.Integer, db.ForeignKey("playlists.id"), nullable=True)
    # A recorrência que lançou este lançamento: o calendário mostra a ocorrência como paga.
    recurring_id = db.Column(
        db.Integer, db.ForeignKey("recurring_transactions.id", ondelete="SET NULL"), nullable=True, index=True
    )
    description = db.Column(db.String(200), nullable=False)
    amount = db.Column(db.Numeric(12, 2), nullable=False)
    type = db.Column(db.String(20), nullable=False)
    date = db.Column(db.Date, nullable=False)
    notes = db.Column(db.String(500), nullable=True)
    # Os lançamentos de um Aportei/Vendi/Transferir da planilha: dinheiro mudando
    # de lugar, não receita nem despesa. Apagar um apaga o grupo inteiro.
    transfer_group = db.Column(db.Uuid, nullable=True, index=True)
    # Numa conta em outra moeda, `amount` fica nela e isto é quantos reais valia
    # cada unidade naquele dia. Vazio = real. Ver `brl_amount` e `_set_rate`.
    rate = db.Column(db.Numeric(18, 10), nullable=True)
    created_at = db.Column(db.DateTime, default=utcnow)

    def to_dict(self):
        currency = self.account.currency if self.account else "BRL"
        return {
            "id": self.id,
            "account_id": self.account_id,
            "category_id": self.category_id,
            "playlist_id": self.playlist_id,
            "description": self.description,
            "amount": float(self.amount),
            "type": self.type,
            "date": self.date.isoformat() if self.date else None,
            "notes": self.notes,
            "transfer": self.transfer_group is not None,
            "currency": currency,
            "amount_brl": float(self.amount * self.rate) if self.rate is not None else float(self.amount),
            "category": self.category.to_dict() if self.category else None,
            "account_name": self.account.name if self.account else None,
            "playlist": self.playlist.to_dict() if self.playlist else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


@event.listens_for(Session, "before_flush")
def _set_rate(session, _context, _instances):
    """Todo lançamento numa conta em outra moeda sai com a cotação do dia; em real, sem.

    Um lugar só: vale para o Caixa, as recorrentes, a planilha e o que vier.
    O câmbio da Transferir já chega com a sua cotação e ela fica.
    """
    from app.models.account import Account
    from app.services.rates import rate

    with session.no_autoflush:
        for obj in list(session.new) + list(session.dirty):
            if not isinstance(obj, Transaction):
                continue
            account = session.get(Account, obj.account_id) if obj.account_id else None
            currency = account.currency if account else "BRL"
            if currency == "BRL":
                obj.rate = None
                continue
            moved = obj in session.dirty and inspect(obj).attrs.account_id.history.has_changes()
            if obj.rate is None or moved:
                quote = rate(currency)
                if quote is None:
                    raise BadRequest(f"Sem cotação de {currency} agora — confira a internet")
                obj.rate = quote
