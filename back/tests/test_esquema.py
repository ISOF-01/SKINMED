"""Corre db/init/001 y 002 en una BD temporal `skinmed_test` y revisa modelos y restricciones.
Uso (desde back/, con `docker compose up -d`): python -m pytest tests"""
import importlib
from pathlib import Path

import pytest
from sqlalchemy import create_engine, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from src.core.database import DATABASE_URL, Base

MODULOS = ["usuarios", "pacientes", "expediente", "consultas", "captura", "consentimientos", "fotos", "citas", "bitacora"]
for m in MODULOS:
    importlib.import_module(f"src.modules.{m}.models")

INIT = Path(__file__).resolve().parent.parent / "db" / "init"
TEST_URL = DATABASE_URL.rsplit("/", 1)[0] + "/skinmed_test"


@pytest.fixture(scope="module")
def session():
    admin = create_engine(DATABASE_URL, isolation_level="AUTOCOMMIT")
    with admin.connect() as c:
        c.execute(text("DROP DATABASE IF EXISTS skinmed_test"))
        c.execute(text("CREATE DATABASE skinmed_test"))
    engine = create_engine(TEST_URL)
    with engine.begin() as conn:
        for script in sorted(INIT.glob("*.sql")):
            conn.connection.dbapi_connection.execute(script.read_text(encoding="utf-8"))
    with Session(engine) as s:
        yield s
    engine.dispose()
    with admin.connect() as c:
        c.execute(text("DROP DATABASE skinmed_test"))
    admin.dispose()


@pytest.mark.parametrize("modelo", [m.class_ for m in Base.registry.mappers], ids=lambda m: m.__name__)
def test_cada_modelo_lee_datos_de_prueba(session, modelo):
    assert session.scalars(select(modelo)).first() is not None


def test_folio_automatico(session):
    from src.modules.pacientes.models import Paciente

    folio = session.get(Paciente, 1).folio
    assert folio.startswith("EXP-") and folio.endswith("-0001")


def test_relaciones_dentro_del_modulo(session):
    from src.modules.consultas.models import Consulta
    from src.modules.fotos.models import SesionFoto

    assert len(session.get(Consulta, 1).procedimientos) == 2
    assert len(session.get(SesionFoto, 1).fotografias) == 3


@pytest.mark.parametrize("sql", [
    "INSERT INTO fotos.fotografia (sesion_id, angulo, ruta_archivo) VALUES (1, 'frente', 'x.jpg')",  # ángulo repetido
    "INSERT INTO fotos.fotografia (sesion_id, angulo, ruta_archivo) VALUES (3, 'arriba', 'x.jpg')",  # ángulo inválido
    "DELETE FROM pacientes.paciente WHERE id = 1",                                                    # el expediente no se borra
    "INSERT INTO consentimientos.consentimiento (paciente_id, medico_id, tipo, texto_carta, firma_ruta) "
    "VALUES (1, 1, 'tratamiento', 't', 'f.png')",                                                     # tratamiento sin nombre
    "INSERT INTO consultas.procedimiento (consulta_id, zona, producto, cantidad, unidad) VALUES (1, 'z', 'p', 0, 'U')",  # cantidad 0
])
def test_restricciones_rechazan(session, sql):
    with pytest.raises(IntegrityError):
        session.execute(text(sql))
    session.rollback()
