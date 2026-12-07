"""Esquemas Pydantic: lo que cada endpoint recibe (…In / …Update) y regresa (…Out)."""
from datetime import date, datetime
from typing import Annotated, Any, Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator, model_validator

from app import vigencia

ZONA = ZoneInfo("America/Mazatlan")
PRESION = r"^\d{2,3}/\d{2,3}$"
# Validación simple de correo (EmailStr rechazaría dominios de prueba como @skinmed.test)
Correo = Annotated[str, Field(max_length=150, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")]


class Salida(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- Usuarios y autenticación ----------
class LoginIn(BaseModel):
    correo: Correo
    contraseña: str = Field(min_length=1, max_length=72)


class VerificarIn(BaseModel):
    contraseña: str = Field(min_length=1, max_length=72)


Rol = Literal["medico", "admin"]


class UsuarioUpdate(BaseModel):
    """Lo que cada quien puede cambiar de su propia cuenta."""
    nombre: str | None = Field(None, min_length=1, max_length=150)
    correo: Correo | None = Field(None, description="Pide `contraseña_actual`")
    cedula_profesional: str | None = Field(None, max_length=20)
    especialidad: str | None = Field(None, min_length=1, max_length=100)
    contraseña: str | None = Field(None, min_length=8, max_length=72, description="Nueva contraseña; pide `contraseña_actual`")
    contraseña_actual: str | None = Field(None, min_length=1, max_length=72,
                                          description="Obligatoria para cambiar el correo o la contraseña")

    @model_validator(mode="after")
    def _actual_para_cambiar(self):
        if (self.contraseña is not None or self.correo is not None) and not self.contraseña_actual:
            raise ValueError("Para cambiar el correo o la contraseña manda también 'contraseña_actual'")
        return self


class UsuarioNuevo(BaseModel):
    """Cuenta que crea el administrador. La contraseña es temporal: se la da a la persona y ella la cambia."""
    nombre: str = Field(min_length=1, max_length=150)
    correo: Correo
    contraseña: str = Field(min_length=8, max_length=72)
    cedula_profesional: str | None = Field(None, max_length=20)
    especialidad: str = Field("Dermatología", min_length=1, max_length=100)
    rol: Rol = "medico"


class UsuarioAdminUpdate(BaseModel):
    """Lo que el administrador puede cambiar de cualquier cuenta (incluida la contraseña, sin pedir la anterior)."""
    nombre: str | None = Field(None, min_length=1, max_length=150)
    correo: Correo | None = None
    cedula_profesional: str | None = Field(None, max_length=20)
    especialidad: str | None = Field(None, min_length=1, max_length=100)
    rol: Rol | None = None
    activo: bool | None = None
    contraseña: str | None = Field(None, min_length=8, max_length=72, description="Contraseña nueva (temporal)")


class UsuarioOut(Salida):
    id: int
    nombre: str
    correo: str
    cedula_profesional: str | None
    especialidad: str
    activo: bool
    rol: Rol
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
GrupoSanguineo = Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]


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
    escolaridad: str | None = Field(None, max_length=50)
    lugar_nacimiento: str | None = Field(None, max_length=150)
    entidad: str | None = Field(None, max_length=100, description="Entidad federativa")
    grupo_sanguineo: GrupoSanguineo | None = None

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
    escolaridad: str | None
    lugar_nacimiento: str | None
    entidad: str | None
    grupo_sanguineo: GrupoSanguineo | None
    activo: bool


class PacienteListItem(PacienteOut):
    proxima_revaloracion: datetime | None = None
    ultima_visita: datetime | None = Field(None, description="Fecha de la nota de evolución más reciente")


# ---------- Historia clínica ----------
# Las preguntas del formato en papel y de Figma ("Expediente > Historia clínica"). Cada respuesta es Sí/No
# (`presente`; null = no se preguntó) con un detalle opcional. Se guardan en columnas JSONB.
Fototipo = Literal["I", "II", "III", "IV", "V", "VI"]
TipoPiel = Literal["normal", "seca", "grasa", "mixta", "sensible"]
Pronostico = Literal["bueno", "reservado", "malo"]


class Antecedente(BaseModel):
    presente: bool | None = None
    detalle: str | None = Field(None, max_length=500)


# Columnas de la tabla "Antecedentes Familiares y Hereditarios" de la historia en papel:
# línea materna (Madre, Abuela, Abuelo, Otros) y paterna (Padre, Abuela, Abuelo, Otros) y Hermanos.
Familiar = Literal[
    "madre", "abuela_materna", "abuelo_materno", "otros_maternos",
    "padre", "abuela_paterna", "abuelo_paterno", "otros_paternos", "hermanos",
]


class Heredofamiliar(BaseModel):
    enfermedad: str = Field(min_length=1, max_length=100, description="Renglón del papel: Diabetes, Hipertensión arterial, Cardiopatías…")
    presente: bool | None = None
    familiares: list[Familiar] = Field([], description="Familiares que la tienen (casillas del papel)")
    parentesco: str | None = Field(None, max_length=200, description="Detalle libre, p. ej. 'tipo 2' o cuál en 'Otra'")

    @model_validator(mode="after")
    def _coherente(self):
        if len(set(self.familiares)) != len(self.familiares):
            raise ValueError("Cada familiar va una sola vez")
        if self.familiares and self.presente is False:
            raise ValueError("Si nadie en la familia la tiene, no se marcan familiares")
        if self.familiares and self.presente is None:
            self.presente = True
        return self


# Las alergias no van en Patologicos: son `pacientes.alergias` ("Alergias a:" en el papel).
# El orden es el de "Antecedentes Personales & Patológicos" del papel; `detalle` es su columna "Fechas".
class Patologicos(BaseModel):
    varicela: Antecedente = Antecedente()
    rubeola: Antecedente = Antecedente()
    sarampion: Antecedente = Antecedente()
    parotiditis: Antecedente = Antecedente()
    tosferina: Antecedente = Antecedente()
    escarlatina: Antecedente = Antecedente()
    parasitosis: Antecedente = Antecedente()
    hepatitis: Antecedente = Antecedente()
    sida: Antecedente = Antecedente()
    asma: Antecedente = Antecedente()
    disfunciones_endocrinas: Antecedente = Antecedente()
    hipertension: Antecedente = Antecedente()
    cancer: Antecedente = Antecedente()
    ets: Antecedente = Field(Antecedente(), description="Enfermedades de transmisión sexual")
    epilepsia: Antecedente = Antecedente()
    amigdalitis: Antecedente = Antecedente()
    tuberculosis: Antecedente = Antecedente()
    fiebre_reumatica: Antecedente = Antecedente()
    diabetes: Antecedente = Antecedente()
    cardiovasculares: Antecedente = Field(Antecedente(), description="Enfermedades cardiovasculares")
    artritis: Antecedente = Antecedente()
    traumatismos: Antecedente = Field(Antecedente(), description="Traumatismos con secuelas")
    cirugias: Antecedente = Field(Antecedente(), description="Intervención quirúrgica")
    transfusiones: Antecedente = Field(Antecedente(), description="Transfusión sanguínea")
    # No vienen en el papel pero importan en estética (se ven en la pantalla, no en el PDF).
    hospitalizaciones: Antecedente = Antecedente()
    medicamentos_actuales: Antecedente = Antecedente()
    queloides: Antecedente = Field(Antecedente(), description="Queloides o mala cicatrización")


class Drogas(Antecedente):
    fecha_inicio: date | None = None
    fecha_fin: date | None = None

    @model_validator(mode="after")
    def _orden(self):
        if self.fecha_inicio and self.fecha_fin and self.fecha_fin < self.fecha_inicio:
            raise ValueError("La fecha de fin no puede ser anterior a la de inicio")
        return self


class NoPatologicos(BaseModel):
    tabaquismo: Antecedente = Antecedente()
    alcoholismo: Antecedente = Antecedente()
    drogas: Drogas = Drogas()
    actividad_fisica: Antecedente = Antecedente()
    exposicion_solar: Antecedente = Field(Antecedente(), description="Exposición solar frecuente")
    otros: Antecedente = Field(Antecedente(), description="\"Otros\" del papel: especifique")


class GinecoObstetricos(BaseModel):
    fum: date | None = Field(None, description="Fecha de la última menstruación")
    embarazo_actual: bool | None = None
    lactancia: bool | None = None
    gestas: int | None = Field(None, ge=0, le=30)
    partos: int | None = Field(None, ge=0, le=30)
    cesareas: int | None = Field(None, ge=0, le=30)
    abortos: int | None = Field(None, ge=0, le=30)
    metodo_anticonceptivo: str | None = Field(None, max_length=150)


# Las cinco columnas de la hoja 2 del papel, cada una con sus observaciones.
class ExploracionSistemas(BaseModel):
    circulatorio: str | None = None
    nervioso: str | None = None
    respiratorio: str | None = None
    digestivo: str | None = None
    oseo: str | None = None


def _pronostico(v):
    # Acepta 'Bueno' o 'bueno' (el frontend mandaba la etiqueta) y lo guarda en minúsculas.
    return v.strip().lower() if isinstance(v, str) else v


def _sin_repetidas(v):
    if v and len({h.enfermedad.strip().lower() for h in v}) != len(v):
        raise ValueError("Cada enfermedad va una sola vez en heredofamiliares")
    return v


LIBRE = "Texto libre (registros anteriores u observaciones)"


class HistoriaIn(BaseModel):
    antecedentes_heredofamiliares: str | None = Field(None, description=LIBRE)
    antecedentes_patologicos: str | None = Field(None, description=LIBRE)
    antecedentes_no_patologicos: str | None = Field(None, description=LIBRE)
    antecedentes_gineco_obstetricos: str | None = Field(None, description=LIBRE)
    heredofamiliares: list[Heredofamiliar] | None = Field(None, max_length=30)
    patologicos: Patologicos | None = None
    no_patologicos: NoPatologicos | None = None
    gineco_obstetricos: GinecoObstetricos | None = None
    padecimiento_actual: str | None = None
    peso_kg: float | None = Field(None, gt=0, lt=500)
    talla_cm: float | None = Field(None, ge=30, le=250)
    presion_arterial: str | None = Field(None, pattern=PRESION, description="Sin brazo especificado (registros anteriores)")
    presion_arterial_derecha: str | None = Field(None, pattern=PRESION, description="Brazo derecho, p. ej. 120/80")
    presion_arterial_izquierda: str | None = Field(None, pattern=PRESION, description="Brazo izquierdo, p. ej. 120/80")
    frecuencia_cardiaca: int | None = Field(None, ge=20, le=300)
    frecuencia_respiratoria: int | None = Field(None, ge=5, le=80)
    temperatura_c: float | None = Field(None, ge=30, le=45)
    fototipo: Fototipo | None = Field(None, description="Escala de Fitzpatrick")
    tipo_piel: TipoPiel | None = None
    exploracion_fisica: str | None = Field(None, description="Exploración de la zona")
    exploracion_sistemas: ExploracionSistemas | None = None
    diagnostico: str | None = None
    plan_tratamiento: str | None = None
    pronostico: Pronostico | None = None

    _normalizar_pronostico = field_validator("pronostico", mode="before")(_pronostico)

    _heredo_sin_repetidas = field_validator("heredofamiliares")(_sin_repetidas)


class AntecedentesCapturaIn(BaseModel):
    """Lo que el paciente contesta en la tablet (paso 2 de la ficha). Solo se cambian las secciones que se envían."""
    heredofamiliares: list[Heredofamiliar] | None = Field(None, max_length=30)
    patologicos: Patologicos | None = None
    no_patologicos: NoPatologicos | None = None
    gineco_obstetricos: GinecoObstetricos | None = None

    _heredo_sin_repetidas = field_validator("heredofamiliares")(_sin_repetidas)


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
    heredofamiliares: list[Heredofamiliar] | None
    patologicos: Patologicos | None
    no_patologicos: NoPatologicos | None
    gineco_obstetricos: GinecoObstetricos | None
    padecimiento_actual: str | None
    peso_kg: float | None
    talla_cm: float | None
    presion_arterial: str | None
    presion_arterial_derecha: str | None
    presion_arterial_izquierda: str | None
    frecuencia_cardiaca: int | None
    frecuencia_respiratoria: int | None
    temperatura_c: float | None
    fototipo: Fototipo | None
    tipo_piel: TipoPiel | None
    exploracion_fisica: str | None
    exploracion_sistemas: ExploracionSistemas | None
    diagnostico: str | None
    plan_tratamiento: str | None
    pronostico: Pronostico | None

    @computed_field(description="Índice de masa corporal (kg/m²), calculado con peso y talla")
    @property
    def imc(self) -> float | None:
        if not self.peso_kg or not self.talla_cm:
            return None
        return round(self.peso_kg / (self.talla_cm / 100) ** 2, 1)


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
    tipo: Literal["tratamiento", "fotografia", "ficha"]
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
    tipo: Literal["tratamiento", "fotografia", "ficha"]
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

    @computed_field
    @property
    def vigente_hasta(self) -> datetime | None:
        # Cartas de tratamiento: hasta cuándo cubren (app/vigencia.py). Null = no caduca o no es de tratamiento.
        return vigencia.vigente_hasta(self.tipo, self.tratamiento, self.fecha_firma)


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


class RecordatoriosConfigOut(BaseModel):
    """Si el consultorio tiene Gmail configurado. Los recordatorios son opcionales: sin Gmail, la Agenda no los ofrece."""
    activos: bool


class RecordatoriosOut(BaseModel):
    """Resultado de enviar los recordatorios pendientes por Gmail."""
    enviados: int
    sin_correo: int = Field(description="Citas que no se avisaron porque el paciente no tiene correo")
    fallidos: int = Field(description="Gmail no aceptó el correo; se reintenta en la siguiente revisión")


# ---------- Versiones de la historia clínica ----------
class HistoriaVersionOut(Salida):
    """Cómo estaba la historia clínica ANTES de un cambio: `datos` es la copia completa y `campos`, lo que se cambió."""
    id: int
    historia_id: int
    usuario_id: int
    usuario_nombre: str
    fecha: datetime
    campos: list[str]
    datos: dict[str, Any]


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
