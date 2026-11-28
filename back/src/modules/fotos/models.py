from datetime import datetime

from sqlalchemy import ForeignKey, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.core.database import Base


class SesionFoto(Base):
    __tablename__ = "sesion_foto"
    __table_args__ = {"schema": "fotos"}

    id: Mapped[int] = mapped_column(primary_key=True)
    paciente_id: Mapped[int] = mapped_column(ForeignKey("pacientes.paciente.id"))
    medico_id: Mapped[int] = mapped_column(ForeignKey("usuarios.usuario.id"))
    consulta_id: Mapped[int | None] = mapped_column(ForeignKey("consultas.consulta.id"))
    fecha: Mapped[datetime] = mapped_column(server_default=text("now()"))

    fotografias: Mapped[list["Fotografia"]] = relationship(back_populates="sesion")


class Fotografia(Base):
    __tablename__ = "fotografia"
    __table_args__ = {"schema": "fotos"}

    id: Mapped[int] = mapped_column(primary_key=True)
    sesion_id: Mapped[int] = mapped_column(ForeignKey("fotos.sesion_foto.id"))
    angulo: Mapped[str]  # 'frente' | 'perfil_derecho' | 'perfil_izquierdo' (uno de cada uno por sesión)
    ruta_archivo: Mapped[str]
    creado_en: Mapped[datetime] = mapped_column(server_default=text("now()"))

    sesion: Mapped[SesionFoto] = relationship(back_populates="fotografias")
