"""SQLAlchemy models. They mirror db/schema.sql, which is the source of truth: change both together."""
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import ForeignKey, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class Usuario(Base):
    __tablename__ = "usuarios"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str]
    correo: Mapped[str] = mapped_column(unique=True)
    password_hash: Mapped[str]
    cedula_profesional: Mapped[str | None]
    especialidad: Mapped[str] = mapped_column(server_default=text("'Dermatología'"))
    activo: Mapped[bool] = mapped_column(server_default=text("true"))
    creado_en: Mapped[datetime] = mapped_column(server_default=text("now()"))
    rol: Mapped[str] = mapped_column(server_default=text("'medico'"))  # 'medico' | 'admin'
    # Va dentro de cada token: al cambiar la contraseña o desactivar la cuenta sube, y los tokens anteriores dejan de valer.
    version_sesion: Mapped[int] = mapped_column(server_default=text("0"))


class Paciente(Base):
    __tablename__ = "pacientes"

    id: Mapped[int] = mapped_column(primary_key=True)
    folio: Mapped[str] = mapped_column(unique=True, server_default=text("'PAC-' || lpad(nextval('pacientes_folio_seq')::text, 6, '0')"))
    fecha_registro: Mapped[datetime] = mapped_column(server_default=text("now()"))
    nombre: Mapped[str]
    apellidos: Mapped[str]
    fecha_nacimiento: Mapped[date | None]
    sexo: Mapped[str | None]
    telefono: Mapped[str | None]
    correo: Mapped[str | None]
    domicilio: Mapped[str | None]
    ocupacion: Mapped[str | None]
    estado_civil: Mapped[str | None]
    contacto_emergencia: Mapped[str | None]
    alergias: Mapped[str | None]
    escolaridad: Mapped[str | None]
    lugar_nacimiento: Mapped[str | None]
    entidad: Mapped[str | None]
    grupo_sanguineo: Mapped[str | None]
    activo: Mapped[bool] = mapped_column(server_default=text("true"))

    historia_clinica: Mapped["HistoriaClinica | None"] = relationship(back_populates="paciente")
    notas: Mapped[list["NotaEvolucion"]] = relationship(back_populates="paciente", order_by="NotaEvolucion.fecha")
    consentimientos: Mapped[list["Consentimiento"]] = relationship(back_populates="paciente")
    sesiones_foto: Mapped[list["SesionFoto"]] = relationship(back_populates="paciente", order_by="SesionFoto.fecha")
    citas: Mapped[list["Cita"]] = relationship(back_populates="paciente", order_by="Cita.fecha_hora")


class HistoriaClinica(Base):
    __tablename__ = "historias_clinicas"

    id: Mapped[int] = mapped_column(primary_key=True)
    paciente_id: Mapped[int] = mapped_column(ForeignKey("pacientes.id"), unique=True)
    medico_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"))
    fecha: Mapped[datetime] = mapped_column(server_default=text("now()"))
    antecedentes_heredofamiliares: Mapped[str | None]
    antecedentes_patologicos: Mapped[str | None]
    antecedentes_no_patologicos: Mapped[str | None]
    antecedentes_gineco_obstetricos: Mapped[str | None]
    heredofamiliares: Mapped[list | None] = mapped_column(JSONB)
    patologicos: Mapped[dict | None] = mapped_column(JSONB)
    no_patologicos: Mapped[dict | None] = mapped_column(JSONB)
    gineco_obstetricos: Mapped[dict | None] = mapped_column(JSONB)
    padecimiento_actual: Mapped[str | None]
    peso_kg: Mapped[Decimal | None]
    talla_cm: Mapped[Decimal | None]
    presion_arterial: Mapped[str | None]
    presion_arterial_derecha: Mapped[str | None]
    presion_arterial_izquierda: Mapped[str | None]
    frecuencia_cardiaca: Mapped[int | None]
    frecuencia_respiratoria: Mapped[int | None]
    temperatura_c: Mapped[Decimal | None]
    fototipo: Mapped[str | None]
    tipo_piel: Mapped[str | None]
    exploracion_fisica: Mapped[str | None]
    exploracion_sistemas: Mapped[dict | None] = mapped_column(JSONB)
    diagnostico: Mapped[str | None]
    plan_tratamiento: Mapped[str | None]
    pronostico: Mapped[str | None]

    paciente: Mapped[Paciente] = relationship(back_populates="historia_clinica")
    medico: Mapped[Usuario] = relationship()


class HistoriaClinicaVersion(Base):
    """Cómo estaba la historia clínica ANTES de un cambio (copia completa en `datos`)."""
    __tablename__ = "historias_clinicas_versiones"

    id: Mapped[int] = mapped_column(primary_key=True)
    historia_id: Mapped[int] = mapped_column(ForeignKey("historias_clinicas.id"))
    paciente_id: Mapped[int] = mapped_column(ForeignKey("pacientes.id"))
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"))  # quien hizo el cambio
    fecha: Mapped[datetime] = mapped_column(server_default=text("now()"))
    campos: Mapped[list] = mapped_column(JSONB)  # campos que cambiaron
    datos: Mapped[dict] = mapped_column(JSONB)


class NotaEvolucion(Base):
    __tablename__ = "notas_evolucion"

    id: Mapped[int] = mapped_column(primary_key=True)
    paciente_id: Mapped[int] = mapped_column(ForeignKey("pacientes.id"))
    medico_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"))
    fecha: Mapped[datetime] = mapped_column(server_default=text("now()"))
    motivo: Mapped[str | None]  # la API lo exige; las notas anteriores a la migración 0003 no lo tienen
    evolucion: Mapped[str]
    presion_arterial: Mapped[str | None]
    frecuencia_cardiaca: Mapped[int | None]
    temperatura_c: Mapped[Decimal | None]
    peso_kg: Mapped[Decimal | None]
    diagnostico: Mapped[str | None]
    plan: Mapped[str | None]
    corrige_nota_id: Mapped[int | None] = mapped_column(ForeignKey("notas_evolucion.id"))

    paciente: Mapped[Paciente] = relationship(back_populates="notas")
    procedimientos: Mapped[list["Procedimiento"]] = relationship(back_populates="nota", order_by="Procedimiento.id")
    medico: Mapped[Usuario] = relationship()


class Procedimiento(Base):
    __tablename__ = "procedimientos"

    id: Mapped[int] = mapped_column(primary_key=True)
    nota_id: Mapped[int] = mapped_column(ForeignKey("notas_evolucion.id"))
    zona: Mapped[str]
    producto: Mapped[str]
    cantidad: Mapped[Decimal]
    unidad: Mapped[str]
    observaciones: Mapped[str | None]

    nota: Mapped[NotaEvolucion] = relationship(back_populates="procedimientos")


class Consentimiento(Base):
    __tablename__ = "consentimientos"

    id: Mapped[int] = mapped_column(primary_key=True)
    paciente_id: Mapped[int] = mapped_column(ForeignKey("pacientes.id"))
    medico_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"))
    tipo: Mapped[str]  # 'tratamiento' | 'fotografia' | 'ficha'
    tratamiento: Mapped[str | None]
    respuesta: Mapped[str | None]  # 'acepta' | 'rechaza'; obligatoria en fotografías
    texto_carta: Mapped[str]
    firma_ruta: Mapped[str]
    fecha_firma: Mapped[datetime] = mapped_column(server_default=text("now()"))
    # Copia del médico al momento de firmar (la carta no cambia si después edita su perfil)
    medico_nombre: Mapped[str]
    medico_cedula: Mapped[str | None]
    lugar: Mapped[str | None]
    testigo1_nombre: Mapped[str | None]
    testigo1_firma_ruta: Mapped[str | None]
    testigo2_nombre: Mapped[str | None]
    testigo2_firma_ruta: Mapped[str | None]

    paciente: Mapped[Paciente] = relationship(back_populates="consentimientos")
    medico: Mapped["Usuario"] = relationship()


class SesionFoto(Base):
    __tablename__ = "sesiones_foto"

    id: Mapped[int] = mapped_column(primary_key=True)
    paciente_id: Mapped[int] = mapped_column(ForeignKey("pacientes.id"))
    medico_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"))
    nota_id: Mapped[int | None] = mapped_column(ForeignKey("notas_evolucion.id"))
    fecha: Mapped[datetime] = mapped_column(server_default=text("now()"))

    paciente: Mapped[Paciente] = relationship(back_populates="sesiones_foto")
    fotografias: Mapped[list["Fotografia"]] = relationship(back_populates="sesion")


class Fotografia(Base):
    __tablename__ = "fotografias"

    id: Mapped[int] = mapped_column(primary_key=True)
    sesion_id: Mapped[int] = mapped_column(ForeignKey("sesiones_foto.id"))
    angulo: Mapped[str]  # 'frente' | 'perfil_derecho' | 'perfil_izquierdo'
    ruta_archivo: Mapped[str]
    creado_en: Mapped[datetime] = mapped_column(server_default=text("now()"))

    sesion: Mapped[SesionFoto] = relationship(back_populates="fotografias")


class Cita(Base):
    __tablename__ = "citas"

    id: Mapped[int] = mapped_column(primary_key=True)
    paciente_id: Mapped[int] = mapped_column(ForeignKey("pacientes.id"))
    medico_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"))
    fecha_hora: Mapped[datetime]
    tipo: Mapped[str]  # 'consulta' | 'revaloracion'
    estado: Mapped[str] = mapped_column(server_default=text("'programada'"))
    recordatorio_enviado: Mapped[bool] = mapped_column(server_default=text("false"))
    notas: Mapped[str | None]

    paciente: Mapped[Paciente] = relationship(back_populates="citas")


class Bitacora(Base):
    __tablename__ = "bitacora"

    id: Mapped[int] = mapped_column(primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"))
    paciente_id: Mapped[int | None] = mapped_column(ForeignKey("pacientes.id"))
    accion: Mapped[str]  # 'consulta' | 'alta' | 'modificacion'
    tabla: Mapped[str]
    registro_id: Mapped[int | None]
    detalle: Mapped[dict | None] = mapped_column(JSONB)
    fecha: Mapped[datetime] = mapped_column(server_default=text("now()"))
