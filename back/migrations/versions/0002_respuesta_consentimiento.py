"""Respuesta del paciente en consentimientos (issue #6)

Revision ID: 0002
Revises: 0001
"""
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE consentimientos ADD COLUMN respuesta VARCHAR(10) "
               "CONSTRAINT consentimientos_respuesta_check CHECK (respuesta IN ('acepta', 'rechaza'))")
    # NOT VALID: las autorizaciones anteriores quedan sin respuesta (no se inventa un "Sí", y por lo
    # tanto no dan permiso); toda fila nueva de fotografía sí está obligada a traerla.
    op.execute("ALTER TABLE consentimientos ADD CONSTRAINT ck_consentimientos_respuesta_foto "
               "CHECK (tipo <> 'fotografia' OR respuesta IS NOT NULL) NOT VALID")


def downgrade() -> None:
    # Quitar la columna borraría lo que respondió cada paciente.
    raise NotImplementedError("Esta migración no se revierte")
