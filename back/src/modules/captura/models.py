from datetime import datetime

from sqlalchemy import ForeignKey, text
from sqlalchemy.orm import Mapped, mapped_column

from src.core.database import Base


class SesionCaptura(Base):
    """Modo captura en la tablet. finalizada_en se llena al cerrar con la contraseña del médico."""

    __tablename__ = "sesion_captura"
    __table_args__ = {"schema": "captura"}

    id: Mapped[int] = mapped_column(primary_key=True)
    paciente_id: Mapped[int] = mapped_column(ForeignKey("pacientes.paciente.id"))
    medico_id: Mapped[int] = mapped_column(ForeignKey("usuarios.usuario.id"))
    iniciada_en: Mapped[datetime] = mapped_column(server_default=text("now()"))
    finalizada_en: Mapped[datetime | None]
