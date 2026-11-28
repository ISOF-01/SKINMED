from datetime import datetime
from decimal import Decimal

from sqlalchemy import ForeignKey, text
from sqlalchemy.orm import Mapped, mapped_column

from src.core.database import Base


class HistoriaClinica(Base):
    __tablename__ = "historia_clinica"
    __table_args__ = {"schema": "expediente"}

    id: Mapped[int] = mapped_column(primary_key=True)
    paciente_id: Mapped[int] = mapped_column(ForeignKey("pacientes.paciente.id"), unique=True)
    medico_id: Mapped[int] = mapped_column(ForeignKey("usuarios.usuario.id"))
    fecha: Mapped[datetime] = mapped_column(server_default=text("now()"))
    antecedentes_heredofamiliares: Mapped[str | None]
    antecedentes_patologicos: Mapped[str | None]
    antecedentes_no_patologicos: Mapped[str | None]
    antecedentes_gineco_obstetricos: Mapped[str | None]
    padecimiento_actual: Mapped[str | None]
    peso_kg: Mapped[Decimal | None]
    talla_cm: Mapped[Decimal | None]
    presion_arterial: Mapped[str | None]
    frecuencia_cardiaca: Mapped[int | None]
    frecuencia_respiratoria: Mapped[int | None]
    temperatura_c: Mapped[Decimal | None]
    exploracion_fisica: Mapped[str | None]
    diagnostico: Mapped[str | None]
    plan_tratamiento: Mapped[str | None]
    pronostico: Mapped[str | None]


class NotaEvolucion(Base):
    """No se edita: una corrección es una nota nueva con corrige_nota_id (NOM-004)."""

    __tablename__ = "nota_evolucion"
    __table_args__ = {"schema": "expediente"}

    id: Mapped[int] = mapped_column(primary_key=True)
    paciente_id: Mapped[int] = mapped_column(ForeignKey("pacientes.paciente.id"))
    medico_id: Mapped[int] = mapped_column(ForeignKey("usuarios.usuario.id"))
    fecha: Mapped[datetime] = mapped_column(server_default=text("now()"))
    evolucion: Mapped[str]
    presion_arterial: Mapped[str | None]
    frecuencia_cardiaca: Mapped[int | None]
    temperatura_c: Mapped[Decimal | None]
    peso_kg: Mapped[Decimal | None]
    diagnostico: Mapped[str | None]
    plan: Mapped[str | None]
    corrige_nota_id: Mapped[int | None] = mapped_column(ForeignKey("expediente.nota_evolucion.id"))
