"""Motivo de consulta en las notas de evolución (issue #26)

Revision ID: 0003
Revises: 0002
"""
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Nullable: las notas anteriores no tienen motivo y no se inventa uno (las notas no se editan).
    # La API lo exige en toda nota nueva.
    op.execute("ALTER TABLE notas_evolucion ADD COLUMN motivo TEXT")


def downgrade() -> None:
    # Quitar la columna borraría el motivo de las notas ya guardadas.
    raise NotImplementedError("Esta migración no se revierte")
