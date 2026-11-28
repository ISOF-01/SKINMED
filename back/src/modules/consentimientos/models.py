from datetime import datetime

from sqlalchemy import ForeignKey, text
from sqlalchemy.orm import Mapped, mapped_column

from src.core.database import Base


class Consentimiento(Base):
    __tablename__ = "consentimiento"
    __table_args__ = {"schema": "consentimientos"}

    id: Mapped[int] = mapped_column(primary_key=True)
    paciente_id: Mapped[int] = mapped_column(ForeignKey("pacientes.paciente.id"))
    medico_id: Mapped[int] = mapped_column(ForeignKey("usuarios.usuario.id"))
    tipo: Mapped[str]  # 'tratamiento' | 'fotografia'
    tratamiento: Mapped[str | None]  # obligatorio si tipo = 'tratamiento'
    texto_carta: Mapped[str]
    firma_ruta: Mapped[str]
    fecha_firma: Mapped[datetime] = mapped_column(server_default=text("now()"))
