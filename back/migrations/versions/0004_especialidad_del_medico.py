"""Especialidad del médico (issue #26)

Revision ID: 0004
Revises: 0003
"""
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # El consultorio es de dermatología: es lo que el menú mostraba fijo para todos los médicos.
    op.execute("ALTER TABLE usuarios ADD COLUMN especialidad VARCHAR(100) NOT NULL DEFAULT 'Dermatología'")


def downgrade() -> None:
    op.execute("ALTER TABLE usuarios DROP COLUMN especialidad")
