"""Consentimientos: lugar, 2 testigos y copia del médico al firmar (issue #26)

Revision ID: 0005
Revises: 0004
"""
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        ALTER TABLE consentimientos
            ADD COLUMN medico_nombre       VARCHAR(150),
            ADD COLUMN medico_cedula       VARCHAR(20),
            ADD COLUMN lugar               VARCHAR(150),
            ADD COLUMN testigo1_nombre     VARCHAR(150),
            ADD COLUMN testigo1_firma_ruta VARCHAR(255),
            ADD COLUMN testigo2_nombre     VARCHAR(150),
            ADD COLUMN testigo2_firma_ruta VARCHAR(255)
    """)
    # Las cartas ya firmadas toman el nombre y la cédula que el médico tiene hoy en su perfil.
    op.execute("""
        UPDATE consentimientos c
           SET medico_nombre = u.nombre, medico_cedula = u.cedula_profesional
          FROM usuarios u
         WHERE u.id = c.medico_id
    """)
    op.execute("ALTER TABLE consentimientos ALTER COLUMN medico_nombre SET NOT NULL")
    op.execute("ALTER TABLE consentimientos ADD CONSTRAINT ck_consentimientos_testigo1 "
               "CHECK ((testigo1_nombre IS NULL) = (testigo1_firma_ruta IS NULL))")
    op.execute("ALTER TABLE consentimientos ADD CONSTRAINT ck_consentimientos_testigo2 "
               "CHECK ((testigo2_nombre IS NULL) = (testigo2_firma_ruta IS NULL))")


def downgrade() -> None:
    # Quitar las columnas borraría los testigos y el lugar de las cartas ya firmadas.
    raise NotImplementedError("Esta migración no se revierte")
