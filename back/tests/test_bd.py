"""Las pruebas nunca deben conectarse por el pooler de Neon (no necesita base de datos)."""
import pytest

from tests import bd


def test_rechaza_el_pooler(monkeypatch):
    monkeypatch.setenv("TEST_DATABASE_URL", "postgresql://u:p@ep-algo-123-pooler.c-8.us-east-2.aws.neon.tech/neondb")
    with pytest.raises(pytest.exit.Exception):
        bd.url_de_pruebas()


def test_usa_la_conexion_directa(monkeypatch):
    monkeypatch.delenv("TEST_DATABASE_URL", raising=False)
    monkeypatch.setenv("DATABASE_URL_UNPOOLED", "postgresql://u:p@ep-algo-123.c-8.us-east-2.aws.neon.tech/neondb")
    assert bd.url_de_pruebas() == "postgresql+psycopg://u:p@ep-algo-123.c-8.us-east-2.aws.neon.tech/neondb"


def test_el_esquema_va_en_las_opciones_de_conexion(monkeypatch):
    monkeypatch.setenv("TEST_DATABASE_URL", "postgresql://u:p@localhost/skinmed")
    llamadas = []
    monkeypatch.setattr(bd, "create_engine", lambda url, **kw: llamadas.append((url, kw)))
    bd.engine_de_pruebas("skinmed_test")
    assert llamadas == [("postgresql+psycopg://u:p@localhost/skinmed",
                         {"connect_args": {"options": "-csearch_path=skinmed_test"}})]
