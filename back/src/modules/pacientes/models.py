from datetime import date, datetime

from sqlalchemy import FetchedValue, text
from sqlalchemy.orm import Mapped, mapped_column

from src.core.database import Base


class Paciente(Base):
    __tablename__ = "paciente"
    __table_args__ = {"schema": "pacientes"}

    id: Mapped[int] = mapped_column(primary_key=True)
    folio: Mapped[str] = mapped_column(unique=True, server_default=FetchedValue())  # lo genera la BD: EXP-2026-0001
    fecha_registro: Mapped[datetime] = mapped_column(server_default=text("now()"))
    nombre: Mapped[str]
    apellidos: Mapped[str]
    fecha_nacimiento: Mapped[date | None]
    sexo: Mapped[str | None]
    telefono: Mapped[str | None]
    correo: Mapped[str | None]
    domicilio: Mapped[str | None]
    ocupacion: Mapped[str | None]
    alergias: Mapped[str | None]
    activo: Mapped[bool] = mapped_column(server_default=text("true"))
