"""Historia clínica estructurada y datos generales del paciente (issue #26)

Revision ID: 0006
Revises: 0005
"""
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        ALTER TABLE pacientes
            ADD COLUMN escolaridad      VARCHAR(50),
            ADD COLUMN lugar_nacimiento VARCHAR(150),
            ADD COLUMN entidad          VARCHAR(100),
            ADD COLUMN grupo_sanguineo  VARCHAR(3)
                CONSTRAINT pacientes_grupo_sanguineo_check
                CHECK (grupo_sanguineo IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'))
    """)
    op.execute("""
        ALTER TABLE historias_clinicas
            ADD COLUMN heredofamiliares           JSONB,
            ADD COLUMN patologicos                JSONB,
            ADD COLUMN no_patologicos             JSONB,
            ADD COLUMN gineco_obstetricos         JSONB,
            ADD COLUMN presion_arterial_derecha   VARCHAR(10),
            ADD COLUMN presion_arterial_izquierda VARCHAR(10),
            ADD COLUMN fototipo                   VARCHAR(3)
                CONSTRAINT historias_clinicas_fototipo_check CHECK (fototipo IN ('I', 'II', 'III', 'IV', 'V', 'VI')),
            ADD COLUMN tipo_piel                  VARCHAR(10)
                CONSTRAINT historias_clinicas_tipo_piel_check
                CHECK (tipo_piel IN ('normal', 'seca', 'grasa', 'mixta', 'sensible')),
            ADD COLUMN exploracion_sistemas       JSONB
    """)
    # El pronóstico era texto libre ("Bueno"); ahora es bueno | reservado | malo. Si quedara otro valor,
    # el CHECK falla y la migración no se aplica: no se borra lo que escribió el médico.
    op.execute("UPDATE historias_clinicas SET pronostico = lower(trim(pronostico)) WHERE pronostico IS NOT NULL")
    op.execute("ALTER TABLE historias_clinicas ALTER COLUMN pronostico TYPE VARCHAR(10)")
    op.execute("ALTER TABLE historias_clinicas ADD CONSTRAINT historias_clinicas_pronostico_check "
               "CHECK (pronostico IN ('bueno', 'reservado', 'malo'))")


def downgrade() -> None:
    # Quitar las columnas borraría los antecedentes capturados con el formato nuevo.
    raise NotImplementedError("Esta migración no se revierte")
