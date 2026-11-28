from datetime import datetime

from sqlalchemy import ForeignKey, text
from sqlalchemy.orm import Mapped, mapped_column

from src.core.database import Base


class Cita(Base):
    __tablename__ = "cita"
    __table_args__ = {"schema": "citas"}

    id: Mapped[int] = mapped_column(primary_key=True)
    paciente_id: Mapped[int] = mapped_column(ForeignKey("pacientes.paciente.id"))
    medico_id: Mapped[int] = mapped_column(ForeignKey("usuarios.usuario.id"))
    fecha_hora: Mapped[datetime]
    tipo: Mapped[str]  # 'consulta' | 'revaloracion'
    estado: Mapped[str] = mapped_column(server_default=text("'programada'"))  # 'programada' | 'atendida' | 'cancelada'
    recordatorio_enviado: Mapped[bool] = mapped_column(server_default=text("false"))
    notas: Mapped[str | None]
