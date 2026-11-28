from datetime import datetime
from decimal import Decimal

from sqlalchemy import ForeignKey, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.core.database import Base


class Consulta(Base):
    __tablename__ = "consulta"
    __table_args__ = {"schema": "consultas"}

    id: Mapped[int] = mapped_column(primary_key=True)
    paciente_id: Mapped[int] = mapped_column(ForeignKey("pacientes.paciente.id"))
    medico_id: Mapped[int] = mapped_column(ForeignKey("usuarios.usuario.id"))
    nota_id: Mapped[int | None] = mapped_column(ForeignKey("expediente.nota_evolucion.id"))
    fecha: Mapped[datetime] = mapped_column(server_default=text("now()"))
    motivo: Mapped[str | None]

    procedimientos: Mapped[list["Procedimiento"]] = relationship(back_populates="consulta")


class Procedimiento(Base):
    __tablename__ = "procedimiento"
    __table_args__ = {"schema": "consultas"}

    id: Mapped[int] = mapped_column(primary_key=True)
    consulta_id: Mapped[int] = mapped_column(ForeignKey("consultas.consulta.id"))
    zona: Mapped[str]
    producto: Mapped[str]
    cantidad: Mapped[Decimal]
    unidad: Mapped[str]
    observaciones: Mapped[str | None]

    consulta: Mapped[Consulta] = relationship(back_populates="procedimientos")
