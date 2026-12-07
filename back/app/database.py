import os
from pathlib import Path

from dotenv import load_dotenv
import time

from sqlalchemy import create_engine, event, exc
from sqlalchemy.orm import sessionmaker

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql+psycopg://skinmed:skinmed@localhost:5432/skinmed",
)
if DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)

# Conexiones reutilizables. Antes cada petición hacía un "ping" a la base antes de usarla (pool_pre_ping): un viaje
# de ida y vuelta extra entre Render y Neon en cada petición. Ahora solo se comprueba una conexión que lleva más de
# PING_SI_INACTIVA segundos sin usarse (Neon puede haberla cerrado al dormirse), y ninguna vive más de 4 min.
PING_SI_INACTIVA = 30
engine = create_engine(DATABASE_URL, pool_size=5, max_overflow=5, pool_recycle=240)


@event.listens_for(engine, "checkout")
def _comprobar_si_estuvo_inactiva(conexion, registro, _proxy):
    ultima = registro.info.get("ultimo_uso")
    registro.info["ultimo_uso"] = time.monotonic()
    if ultima is None or time.monotonic() - ultima < PING_SI_INACTIVA:
        return
    try:
        cursor = conexion.cursor()
        cursor.execute("SELECT 1")
        cursor.close()
    except Exception as e:  # la conexión murió: el pool la descarta y abre otra
        raise exc.DisconnectionError() from e

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db():
    """FastAPI dependency: `db: Session = Depends(get_db)`."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
