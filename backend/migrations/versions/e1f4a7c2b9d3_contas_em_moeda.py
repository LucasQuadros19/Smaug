"""contas em moeda

Revision ID: e1f4a7c2b9d3
Revises: d8a3b6c4e9f1
Create Date: 2026-12-12 20:00:00.000000

`accounts.currency`: a moeda da conta (BRL, USD, EUR...); o saldo fica nela.
`transactions.rate`: reais por unidade no dia do lançamento, numa conta em outra
moeda (vazio = real). É o que faz o gasto em dólar contar em reais nos relatórios.
"""
from alembic import op
import sqlalchemy as sa


revision = 'e1f4a7c2b9d3'
down_revision = 'd8a3b6c4e9f1'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('accounts', schema=None) as batch_op:
        batch_op.add_column(sa.Column('currency', sa.String(length=3), nullable=False, server_default='BRL'))
    with op.batch_alter_table('transactions', schema=None) as batch_op:
        batch_op.add_column(sa.Column('rate', sa.Numeric(precision=18, scale=10), nullable=True))


def downgrade():
    with op.batch_alter_table('transactions', schema=None) as batch_op:
        batch_op.drop_column('rate')
    with op.batch_alter_table('accounts', schema=None) as batch_op:
        batch_op.drop_column('currency')
