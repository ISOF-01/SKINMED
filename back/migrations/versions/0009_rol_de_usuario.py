"""Rol de usuario: 'medico' o 'admin' (administra las cuentas del sistema)

Revision ID: 0009
Revises: 0008
"""
from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Las cuentas que ya existen quedan como 'medico'; el administrador se crea o se asigna con
    # `python -m scripts.crear_admin`.
    op.execute("""
        ALTER TABLE usuarios ADD COLUMN rol VARCHAR(20) NOT NULL DEFAULT 'medico'
            CONSTRAINT usuarios_rol_check CHECK (rol IN ('medico', 'admin'))
    """)


def downgrade() -> None:
    op.execute("ALTER TABLE usuarios DROP COLUMN rol")
