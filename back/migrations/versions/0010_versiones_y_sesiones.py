"""Versiones anteriores de la historia clínica y versión de sesión de cada usuario

- historias_clinicas_versiones: antes de cada cambio a la historia clínica se guarda cómo estaba (NOM-004).
- usuarios.version_sesion: va dentro de cada token; al cambiar la contraseña o desactivar la cuenta sube y
  las sesiones abiertas en otros dispositivos se cierran.

Revision ID: 0010
Revises: 0009
"""
from alembic import op

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE historias_clinicas_versiones (
            id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            historia_id  INTEGER NOT NULL REFERENCES historias_clinicas (id) ON DELETE RESTRICT,
            paciente_id  INTEGER NOT NULL REFERENCES pacientes (id) ON DELETE RESTRICT,
            usuario_id   INTEGER NOT NULL REFERENCES usuarios (id),
            fecha        TIMESTAMPTZ NOT NULL DEFAULT now(),
            campos       JSONB NOT NULL,
            datos        JSONB NOT NULL
        )
    """)
    op.execute("CREATE INDEX ix_historias_versiones_paciente ON historias_clinicas_versiones (paciente_id, fecha)")
    op.execute("ALTER TABLE usuarios ADD COLUMN version_sesion INTEGER NOT NULL DEFAULT 0")


def downgrade() -> None:
    # Borrar las versiones perdería lo que estaba registrado antes de cada cambio del expediente.
    raise NotImplementedError("Las versiones de la historia clínica no se borran")
