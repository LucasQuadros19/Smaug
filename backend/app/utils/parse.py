import re
from datetime import date
from decimal import Decimal, InvalidOperation

from werkzeug.exceptions import BadRequest

from app.extensions import db

_COLOR = re.compile(r"#[0-9a-fA-F]{3,8}")


def money(value, field, *, allow_zero=False, allow_negative=False, required=True):
    if value is None or value == "":
        if required:
            raise BadRequest(f"Informe {field}")
        return None
    try:
        amount = Decimal(str(value))
    except InvalidOperation:
        raise BadRequest(f"{field} inválido") from None
    if not amount.is_finite():
        raise BadRequest(f"{field} inválido")
    if amount < 0 and not allow_negative:
        raise BadRequest(f"{field} não pode ser negativo")
    if amount == 0 and not (allow_zero or allow_negative):
        raise BadRequest(f"{field} deve ser maior que zero")
    return amount


def iso_date(value, field, *, required=True):
    if value is None or value == "":
        if required:
            raise BadRequest(f"O campo '{field}' é obrigatório (YYYY-MM-DD)")
        return None
    try:
        return date.fromisoformat(str(value))
    except ValueError:
        raise BadRequest(f"{field} inválida (use YYYY-MM-DD)") from None


def color(value, default):
    if value is None or value == "":
        return default
    if not isinstance(value, str) or not _COLOR.fullmatch(value):
        raise BadRequest("Cor inválida (use #RRGGBB)")
    return value


def text(value, field):
    """Texto sem espaços nas pontas; vazio vira "". Número, lista etc. são recusados."""
    if value is None:
        return ""
    if not isinstance(value, str):
        raise BadRequest(f"{field} inválido")
    return value.strip()


def find(model, value):
    """O registro com esse id, ou None se não existe ou se o id nem é um número válido."""
    if isinstance(value, str) and value.isdigit():
        value = int(value)
    if isinstance(value, bool) or not isinstance(value, int) or not 0 < value < 2**31:
        return None
    return db.session.get(model, value)


def brl_account(value):
    """A conta com esse id, só se for em reais. None se não existe.

    Empréstimo, Mercado, planilha, recorrente... contam em reais: um valor em reais
    numa conta em dólar viraria dólar. Conta em outra moeda se usa no Caixa.
    """
    from app.models.account import Account

    account = find(Account, value)
    if account and account.currency != "BRL":
        raise BadRequest(
            f"{account.name} é em {account.currency}: aqui só conta em reais. "
            "Passe o dinheiro para uma conta em reais pelo Transferir do Caixa."
        )
    return account


def position_error(playlist_id):
    """Por que um lançamento digitado não pode ir para essa posição; None se pode.

    Posição automática (Empréstimos, Mercado) vale o que a tela de origem diz: um
    lançamento digitado nela sai da conta sem aumentar a posição, e o dinheiro some.
    """
    from app.models.playlist import Playlist

    if playlist_id in (None, ""):
        return None
    playlist = find(Playlist, playlist_id)
    if not playlist:
        return "playlist_id inválido"
    if playlist.auto_source:
        where = "Empréstimos" if playlist.auto_source == "loans" else "Mercado"
        return f"{playlist.name} é automático, vem da tela de {where}: lance por lá."
    return None
