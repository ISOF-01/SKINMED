"""Conexión de las pruebas a PostgreSQL.

Las pruebas crean y borran su propio esquema y lo fijan en la conexión con la opción de arranque
`-csearch_path=...`, nunca con `SET search_path`. Con un pooler en modo transacción (PgBouncer, el host
`-pooler` de Neon), un SET de sesión se queda pegado en las conexiones del pooler que luego usa la app,
y si el esquema ya se borró, la app deja de encontrar sus tablas. Por eso las pruebas se niegan a
correr por el pooler: usan TEST_DATABASE_URL o DATABASE_URL_UNPOOLED (los escribe `neon link`).
"""
import os

import pytest
from sqlalchemy import create_engine
from sqlalchemy.engine import Engine, make_url

from app.database import DATABASE_URL


def url_de_pruebas() -> str:
    url = os.getenv("TEST_DATABASE_URL") or os.getenv("DATABASE_URL_UNPOOLED") or DATABASE_URL
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg://", 1)
    if "-pooler." in (make_url(url).host or ""):
        pytest.exit(
            "Las pruebas no pueden correr por el pooler de Neon (host '-pooler'): dejarían el search_path "
            "de la app apuntando a un esquema borrado. Define TEST_DATABASE_URL o DATABASE_URL_UNPOOLED "
            "con la conexión directa, de preferencia a una rama de Neon que no sea production.",
            returncode=2,
        )
    return url


def engine_de_pruebas(esquema: str) -> Engine:
    """Engine cuyas conexiones solo ven `esquema`. El ajuste vive y muere con cada conexión."""
    return create_engine(url_de_pruebas(), connect_args={"options": f"-csearch_path={esquema}"})
