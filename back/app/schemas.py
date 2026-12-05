"""Esquemas Pydantic: lo que cada endpoint recibe (…In / …Update) y regresa (…Out)."""
from datetime import date, datetime
from typing import Annotated, Any, Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator, model_validator

ZONA = ZoneInfo("America/Mazatlan")
PRESION = r"^\d{2,3}/\d{2,3}$"
# Validación simple de correo (EmailStr rechazaría dominios de prueba como @skinmed.test)
Correo = Annotated[str, Field(max_length=150, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")]


class Salida(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- Usuarios y autenticación ----------
class RegistroIn(BaseModel):
    nombre: str = Field(min_length=1, max_length=150)
    correo: Correo
    contraseña: str = Field(min_length=8, max_length=72)
    cedula_profesional: str | None = Field(None, max_length=20)
    especialidad: str | None = Field(None, min_length=1, max_length=100, description="Por defecto, Dermatología")
    codigo_registro: str | None = None  # solo se exige si el servidor define CODIGO_REGISTRO


class LoginIn(BaseModel):
    correo: Correo
    contraseña: str = Field(min_length=1, max_length=72)


class VerificarIn(BaseModel):
    contraseña: str = Field(min_length=1, max_length=72)


class UsuarioUpdate(BaseModel):
    nombre: str | None = Field(None, min_length=1, max_length=150)
    cedula_profesional: str | None = Field(None, max_length=20)
    especialidad: str | None = Field(None, min_length=1, max_length=100)
    contraseña: str | None = Field(None, min_length=8, max_length=72, description="Nueva contraseña")
    contraseña_actual: str | None = Field(None, min_length=1, max_length=72,
                                          description="Obligatoria cuando se manda `contraseña`")

    @model_validator(mode="after")
    def _actual_para_cambiar(self):
        if self.contraseña is not None and not self.contraseña_actual:
            raise ValueError("Para cambiar la contraseña manda también 'contraseña_actual'")
        return self


class UsuarioOut(Salida):
    id: int
    nombre: str
    correo: str
    cedula_profesional: str | None
    especialidad: str
    activo: bool
    creado_en: datetime


class MedicoResumen(Salida):
    id: int
    nombre: str
    cedula_profesional: str | None


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    usuario: UsuarioOut


# ---------- Pacientes ----------
class PacienteIn(BaseModel):
    nombre: str = Field(min_length=1, max_length=100)
    apellidos: str = Field(min_length=1, max_length=150)
    fecha_nacimiento: date | None = None
    sexo: Literal["F", "M", "O"] | None = None
    telefono: str | None = Field(None, max_length=20)
    correo: Correo | None = None
    domicilio: str | None = None
    ocupacion: str | None = Field(None, max_length=100)
    estado_civil: str | None = Field(None, max_length=30)
    contacto_emergencia: str | None = Field(None, max_length=200)
    alergias: str | None = None

    @field_validator("fecha_nacimiento")
    @classmethod
    def _no_futura(cls, v):
        if v and v > date.today():
            raise ValueError("La fecha de nacimiento no puede ser futura")
        return v


class PacienteUpdate(PacienteIn):
    """PATCH: todo opcional. `activo=false` da de baja al paciente (nunca se borra)."""
    nombre: str | None = Field(None, min_length=1, max_length=100)
    apellidos: str | None = Field(None, min_length=1, max_length=150)
    activo: bool | None = None


class PacienteOut(Salida):
    id: int
    folio: str
    fecha_registro: datetime
    nombre: str
    apellidos: str
    fecha_nacimiento: date | None
    sexo: Literal["F", "M", "O"] | None
    telefono: str | None
    correo: str | None
    domicilio: str | None
    ocupacion: str | None
    estado_civil: str | None
    contacto_emergencia: str | None
    alergias: str | None
    activo: bool


class PacienteListItem(PacienteOut):
    proxima_revaloracion: datetime | None = None
    ultima_visita: datetime | None = Field(None, description="Fecha de la nota de evolución más reciente")


# ---------- Historia clínica ----------
class HistoriaIn(BaseModel):
    antecedentes_heredofamiliares: str | None = None
    antecedentes_patologicos: str | None = None
    antecedentes_no_patologicos: str | None = None
    antecedentes_gineco_obstetricos: str | None = None
    padecimiento_actual: str | None = None
    peso_kg: float | None = Field(None, gt=0, lt=500)
    talla_cm: float | None = Field(None, ge=30, le=250)
    presion_arterial: str | None = Field(None, pattern=PRESION)
    frecuencia_cardiaca: int | None = Field(None, ge=20, le=300)
    frecuencia_respiratoria: int | None = Field(None, ge=5, le=80)
    temperatura_c: float | None = Field(None, ge=30, le=45)
    exploracion_fisica: str | None = None
    diagnostico: str | None = None
    plan_tratamiento: str | None = None
    pronostico: str | None = None


class HistoriaOut(Salida):
    id: int
    paciente_id: int
    medico_id: int
    medico: MedicoResumen
    fecha: datetime
    antecedentes_heredofamiliares: str | None
    antecedentes_patologicos: str | None
    antecedentes_no_patologicos: str | None
    antecedentes_gineco_obstetricos: str | None
    padecimiento_actual: str | None
    peso_kg: float | None
    talla_cm: float | None
    presion_arterial: str | None
    frecuencia_cardiaca: int | None
    frecuencia_respiratoria: int | None
    temperatura_c: float | None
    exploracion_fisica: str | None
    diagnostico: str | None
    plan_tratamiento: str | None
    pronostico: str | None


# ---------- Notas de evolución y procedimientos ----------
class ProcedimientoIn(BaseModel):
    zona: str = Field(min_length=1, max_length=100)
    producto: str = Field(min_length=1, max_length=150)
    cantidad: float = Field(gt=0, lt=1_000_000)
    unidad: str = Field(min_length=1, max_length=20)
    observaciones: str | None = None


class ProcedimientoOut(Salida):
    id: int
    zona: str
    producto: str
    cantidad: float
    unidad: str
    observaciones: str | None


class NotaIn(BaseModel):
    motivo: str = Field(min_length=1, max_length=500, description="Motivo de consulta (NOM-004)")
    evolucion: str = Field(min_length=1)
    presion_arterial: str | None = Field(None, pattern=PRESION)
    frecuencia_cardiaca: int | None = Field(None, ge=20, le=300)
    temperatura_c: float | None = Field(None, ge=30, le=45)
    peso_kg: float | None = Field(None, gt=0, lt=500)
    diagnostico: str | None = None
    plan: str | None = None
    corrige_nota_id: int | None = None  # las notas no se editan: una corrección es una nota nueva
    procedimientos: list[ProcedimientoIn] = []


class NotaOut(Salida):
    id: int
    paciente_id: int
    medico_id: int
    medico: MedicoResumen
    fecha: datetime
    motivo: str | None = Field(description="Null solo en notas anteriores a que se pidiera el motivo")
    evolucion: str
    presion_arterial: str | None
    frecuencia_cardiaca: int | None
    temperatura_c: float | None
    peso_kg: float | None
    diagnostico: str | None
    plan: str | None
    corrige_nota_id: int | None
    procedimientos: list[ProcedimientoOut]


# ---------- Consentimientos ----------
class ConsentimientoIn(BaseModel):
    tipo: Literal["tratamiento", "fotografia"]
    tratamiento: str | None = Field(None, max_length=150)
    respuesta: Literal["acepta", "rechaza"] | None = Field(None, description="Obligatoria cuando tipo = 'fotografia'")
    texto_carta: str = Field(min_length=1)
    firma_base64: str = Field(min_length=1, description="PNG en base64; acepta el prefijo 'data:image/png;base64,'")
    lugar: str | None = Field(None, max_length=150, description="Lugar donde se firma, p. ej. 'Culiacán, Sinaloa'")
    testigo1_nombre: str | None = Field(None, min_length=1, max_length=150)
    testigo1_firma_base64: str | None = Field(None, min_length=1, description="PNG en base64, como firma_base64")
    testigo2_nombre: str | None = Field(None, min_length=1, max_length=150)
    testigo2_firma_base64: str | None = Field(None, min_length=1, description="PNG en base64, como firma_base64")

    @model_validator(mode="after")
    def _tratamiento_obligatorio(self):
        if self.tipo == "tratamiento" and not self.tratamiento:
            raise ValueError("'tratamiento' es obligatorio cuando tipo = 'tratamiento'")
        if self.tipo == "fotografia" and self.respuesta is None:
            raise ValueError("'respuesta' es obligatoria cuando tipo = 'fotografia'")
        for n in (1, 2):
            if (getattr(self, f"testigo{n}_nombre") is None) != (getattr(self, f"testigo{n}_firma_base64") is None):
                raise ValueError(f"El testigo {n} lleva nombre y firma, o ninguno de los dos")
        return self


class TestigoOut(BaseModel):
    nombre: str
    firma_url: str


class ConsentimientoOut(Salida):
    id: int
    paciente_id: int
    medico_id: int
    medico_nombre: str
    medico_cedula: str | None
    tipo: Literal["tratamiento", "fotografia"]
    tratamiento: str | None
    respuesta: Literal["acepta", "rechaza"] | None
    texto_carta: str
    fecha_firma: datetime
    lugar: str | None
    testigo1_nombre: str | None = Field(exclude=True)
    testigo2_nombre: str | None = Field(exclude=True)

    @computed_field
    @property
    def firma_url(self) -> str:
        return f"/consentimientos/{self.id}/firma"

    @computed_field
    @property
    def testigos(self) -> list[TestigoOut]:
        return [TestigoOut(nombre=nombre, firma_url=f"/consentimientos/{self.id}/testigos/{n}/firma")
                for n, nombre in ((1, self.testigo1_nombre), (2, self.testigo2_nombre)) if nombre]

    @computed_field
    @property
    def pdf_url(self) -> str:
        return f"/consentimientos/{self.id}/pdf"


# ---------- Fotografías ----------
class SesionFotoIn(BaseModel):
    nota_id: int | None = None


class FotografiaOut(Salida):
    id: int
    sesion_id: int
    angulo: Literal["frente", "perfil_derecho", "perfil_izquierdo"]
    creado_en: datetime

    @computed_field
    @property
    def archivo_url(self) -> str:
        return f"/fotografias/{self.id}/archivo"


class SesionFotoOut(Salida):
    id: int
    paciente_id: int
    medico_id: int
    nota_id: int | None
    fecha: datetime
    fotografias: list[FotografiaOut]


# ---------- Citas ----------
def _con_zona(v: datetime) -> datetime:
    """Si el cliente manda la hora sin zona, se interpreta como hora de Sinaloa (America/Mazatlan)."""
    return v.replace(tzinfo=ZONA) if v.tzinfo is None else v


class CitaIn(BaseModel):
    paciente_id: int
    fecha_hora: datetime
    tipo: Literal["consulta", "revaloracion"]
    medico_id: int | None = None  # por defecto, el médico que inicia sesión
    notas: str | None = None

    @field_validator("fecha_hora")
    @classmethod
    def _zona(cls, v):
        return _con_zona(v)


class CitaUpdate(BaseModel):
    fecha_hora: datetime | None = None
    tipo: Literal["consulta", "revaloracion"] | None = None
    estado: Literal["programada", "atendida", "cancelada"] | None = None
    recordatorio_enviado: bool | None = None
    notas: str | None = None

    @field_validator("fecha_hora")
    @classmethod
    def _zona(cls, v):
        return _con_zona(v) if v else v


class CitaOut(Salida):
    id: int
    paciente_id: int
    medico_id: int
    fecha_hora: datetime
    tipo: Literal["consulta", "revaloracion"]
    estado: Literal["programada", "atendida", "cancelada"]
    recordatorio_enviado: bool
    notas: str | None


# ---------- Bitácora ----------
class BitacoraOut(Salida):
    id: int
    usuario_id: int
    paciente_id: int | None
    accion: Literal["consulta", "alta", "modificacion"]
    tabla: str
    registro_id: int | None
    detalle: dict[str, Any] | None
    fecha: datetime
