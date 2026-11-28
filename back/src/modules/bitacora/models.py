from datetime import datetime

from sqlalchemy import BigInteger, ForeignKey, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from src.core.database import Base


class Registro(Base):
    __tablename__ = "registro"
    __table_args__ = {"schema": "bitacora"}

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.usuario.id"))
    paciente_id: Mapped[int | None] = mapped_column(ForeignKey("pacientes.paciente.id"))
    accion: Mapped[str]  # 'consulta' | 'alta' | 'modificacion'
    modulo: Mapped[str]
    tabla: Mapped[str]
    registro_id: Mapped[int | None]
    detalle: Mapped[dict | None] = mapped_column(JSONB)
    fecha: Mapped[datetime] = mapped_column(server_default=text("now()"))
