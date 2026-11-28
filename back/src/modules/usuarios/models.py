from datetime import datetime

from sqlalchemy import text
from sqlalchemy.orm import Mapped, mapped_column

from src.core.database import Base


class Usuario(Base):
    __tablename__ = "usuario"
    __table_args__ = {"schema": "usuarios"}

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str]
    correo: Mapped[str] = mapped_column(unique=True)
    password_hash: Mapped[str]
    cedula_profesional: Mapped[str | None]
    activo: Mapped[bool] = mapped_column(server_default=text("true"))
    creado_en: Mapped[datetime] = mapped_column(server_default=text("now()"))
