
from decimal import Decimal

from app.extensions import db, utcnow
from app.tenancy import Owned

ACCOUNT_TYPES = ("checking", "savings", "credit_card", "cash", "investment")


class Account(Owned, db.Model):
    __tablename__ = "accounts"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    type = db.Column(db.String(20), nullable=False, default="checking")
    initial_balance = db.Column(db.Numeric(12, 2), nullable=False, default=0)
    color = db.Column(db.String(20), nullable=False, default="#6366f1")
    # Saldo e lançamentos ficam nesta moeda; os relatórios convertem para reais.
    currency = db.Column(db.String(3), nullable=False, default="BRL", server_default="BRL")
    created_at = db.Column(db.DateTime, default=utcnow)

    transactions = db.relationship(
        "Transaction", backref="account", cascade="all, delete-orphan"
    )
    recurring_transactions = db.relationship(
        "RecurringTransaction", backref="account", cascade="all, delete-orphan"
    )

    def to_brl(self, value):
        """Quanto `value` (na moeda da conta) vale em reais agora. None sem cotação."""
        from app.services.rates import rate

        r = rate(self.currency)
        return None if r is None else Decimal(value) * r

    def to_dict(self, balance=None):
        balance_brl = self.to_brl(balance) if balance is not None else None
        return {
            "id": self.id,
            "name": self.name,
            "type": self.type,
            "initial_balance": float(self.initial_balance),
            "color": self.color,
            "currency": self.currency,
            "balance": float(balance) if balance is not None else None,
            "balance_brl": float(balance_brl) if balance_brl is not None else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
