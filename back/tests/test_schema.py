"""Loads db/schema.sql + db/seed.sql into a fresh schema and checks the models and constraints.
Needs a reachable PostgreSQL: set DATABASE_URL. It creates and drops its own schema `skinmed_test`."""
from pathlib import Path

import pytest
from sqlalchemy import create_engine, event, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models
from app.database import DATABASE_URL

DB_DIR = Path(__file__).resolve().parent.parent / "db"


@pytest.fixture(scope="module")
def session():
    engine = create_engine(DATABASE_URL)

    @event.listens_for(engine, "connect")
    def _search_path(dbapi_conn, _):
        with dbapi_conn.cursor() as cur:
            cur.execute("SET search_path TO skinmed_test")

    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA IF EXISTS skinmed_test CASCADE; CREATE SCHEMA skinmed_test"))
        conn.exec_driver_sql((DB_DIR / "schema.sql").read_text(encoding="utf-8").replace("%", "%%"))
        conn.exec_driver_sql((DB_DIR / "seed.sql").read_text(encoding="utf-8").replace("%", "%%"))  # psycopg3 treats % as a placeholder
    with Session(engine) as s:
        yield s
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA skinmed_test CASCADE"))
    engine.dispose()


@pytest.mark.parametrize("model", [m.class_ for m in models.Base.registry.mappers])
def test_every_model_reads_seed_rows(session, model):
    assert session.scalars(select(model)).first() is not None


def test_folio_is_automatic(session):
    p = session.scalars(select(models.Paciente).order_by(models.Paciente.id)).first()
    assert p.folio == "PAC-000001"


def test_relationships(session):
    p = session.get(models.Paciente, 1)
    assert p.historia_clinica.diagnostico
    assert len(p.sesiones_foto) == 2 and len(p.sesiones_foto[0].fotografias) == 3
    assert any(c.tipo == "fotografia" for c in p.consentimientos)


@pytest.mark.parametrize("stmt", [
    "INSERT INTO fotografias (sesion_id, angulo, ruta_archivo) VALUES (1, 'frente', 'x.jpg')",  # duplicate angle
    "INSERT INTO fotografias (sesion_id, angulo, ruta_archivo) VALUES (3, 'arriba', 'x.jpg')",  # invalid angle
    "DELETE FROM pacientes WHERE id = 1",                                                        # file must be kept
    "INSERT INTO consentimientos (paciente_id, medico_id, tipo, texto_carta, firma_ruta) VALUES (1, 1, 'tratamiento', 't', 'f.png')",  # treatment without name
    "INSERT INTO consentimientos (paciente_id, medico_id, tipo, texto_carta, firma_ruta) VALUES (1, 1, 'fotografia', 't', 'f.png')",  # photo consent without answer
])
def test_constraints_reject(session, stmt):
    with pytest.raises(IntegrityError):
        session.execute(text(stmt))
    session.rollback()
