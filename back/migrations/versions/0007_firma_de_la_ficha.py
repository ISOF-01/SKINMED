"""Firma del paciente en la ficha del modo captura: consentimiento tipo 'ficha'

Revision ID: 0007
Revises: 0006
"""
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 'ficha': el paciente declara que su ficha es verdadera y firma en la tablet (Figma "Ficha · Paso 3").
    # No lleva tratamiento: el tratamiento solo es obligatorio en las cartas de tipo 'tratamiento'.
    op.execute("""
        ALTER TABLE consentimientos
            DROP CONSTRAINT consentimientos_tipo_check,
            DROP CONSTRAINT consentimientos_check,
            ADD CONSTRAINT consentimientos_tipo_check CHECK (tipo IN ('tratamiento', 'fotografia', 'ficha')),
            ADD CONSTRAINT consentimientos_check CHECK (tipo <> 'tratamiento' OR tratamiento IS NOT NULL)
    """)


def downgrade() -> None:
    op.execute("""
        ALTER TABLE consentimientos
            DROP CONSTRAINT consentimientos_tipo_check,
            DROP CONSTRAINT consentimientos_check,
            ADD CONSTRAINT consentimientos_tipo_check CHECK (tipo IN ('tratamiento', 'fotografia')),
            ADD CONSTRAINT consentimientos_check CHECK (tipo = 'fotografia' OR tratamiento IS NOT NULL)
    """)
