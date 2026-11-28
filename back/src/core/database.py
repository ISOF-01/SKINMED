"""Conexión a PostgreSQL compartida por todos los módulos."""
import os

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

# .env.example trae "postgresql://..."; SQLAlchemy necesita saber que el driver es psycopg 3
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://skinmed:skinmed@localhost:5432/skinmed").replace(
    "postgresql://", "postgresql+psycopg://", 1
)

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False)


class Base(DeclarativeBase):
    pass


def get_db():
    """Dependencia de FastAPI: `db: Session = Depends(get_db)`."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
