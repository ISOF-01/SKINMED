from datetime import date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import vigencia
from app.models import Bitacora, Cita, Consentimiento, HistoriaClinica, HistoriaClinicaVersion, Paciente, Usuario

ZONA_CONSULTORIO = ZoneInfo("America/Mazatlan")


def inicio_de_hoy() -> datetime:
    """Medianoche de hoy en hora del consultorio."""
    return datetime.combine(datetime.now(ZONA_CONSULTORIO).date(), time(0), ZONA_CONSULTORIO)


def exigir_fecha_no_pasada(fecha: datetime) -> None:
    """422 si la cita cae en un día que ya pasó. Hoy sí se puede, aunque la hora ya haya pasado
    (paciente sin cita que llega, o que llega antes)."""
    if fecha < inicio_de_hoy():
        raise HTTPException(422, "No se puede agendar una cita en un día que ya pasó")


def fin_de_hoy() -> datetime:
    """Medianoche de mañana en hora del consultorio: lo que es antes, ya es hoy o pasado."""
    manana = datetime.now(ZONA_CONSULTORIO).date() + timedelta(days=1)
    return datetime.combine(manana, time(0), ZONA_CONSULTORIO)


def cerrar_revaloraciones_de_hoy(db: Session, usuario: Usuario, paciente_id: int, motivo: str) -> list[int]:
    """Marca como atendidas las revaloraciones programadas del paciente para hoy o días anteriores
    (el paciente ya vino). Las de días que aún no llegan se quedan como están."""
    citas = db.scalars(select(Cita).where(Cita.paciente_id == paciente_id, Cita.tipo == "revaloracion",
                                          Cita.estado == "programada", Cita.fecha_hora < fin_de_hoy())).all()
    for cita in citas:
        cita.estado = "atendida"
        registrar(db, usuario, "modificacion", "citas", cita.id, paciente_id, {"campos": ["estado"], "motivo": motivo})
    return [c.id for c in citas]


def obtener_paciente(db: Session, paciente_id: int, escritura: bool = False) -> Paciente:
    """404 si no existe. Con escritura=True también rechaza pacientes dados de baja (activo = false)."""
    paciente = db.get(Paciente, paciente_id)
    if paciente is None:
        raise HTTPException(404, "Paciente no encontrado")
    if escritura and not paciente.activo:
        raise HTTPException(409, "El paciente está dado de baja")
    return paciente


def exigir_autorizacion_fotos(db: Session, paciente_id: int) -> None:
    """403 salvo que la autorización de fotografías más reciente del paciente sea 'acepta'."""
    respuesta = db.scalar(select(Consentimiento.respuesta)
                          .where(Consentimiento.paciente_id == paciente_id, Consentimiento.tipo == "fotografia")
                          .order_by(Consentimiento.fecha_firma.desc(), Consentimiento.id.desc())
                          .limit(1))
    if respuesta != "acepta":
        raise HTTPException(403, "El paciente no ha autorizado que se le tomen fotografías")


def exigir_consentimiento_tratamiento(db: Session, paciente_id: int, productos: list[str]) -> None:
    """409 si algún procedimiento no tiene carta de consentimiento vigente (una por tratamiento).

    La carta cubre el procedimiento cuando su nombre está contenido en el del procedimiento o al revés
    ('Toxina botulínica' cubre 'Toxina botulínica tipo A'). Por tratamiento cuenta la carta MÁS RECIENTE:
    si el paciente la rechazó (retiró su consentimiento) o ya venció (app/vigencia.py), no cubre.
    """
    cartas = db.scalars(
        select(Consentimiento).where(Consentimiento.paciente_id == paciente_id, Consentimiento.tipo == "tratamiento",
                                     Consentimiento.tratamiento.is_not(None))
        .order_by(Consentimiento.fecha_firma.desc(), Consentimiento.id.desc())
    ).all()
    momento = vigencia.ahora()

    def problema(producto: str) -> str | None:
        p = vigencia.normal(producto)
        for c in cartas:  # de la más reciente a la más antigua: la primera que coincide decide
            f = vigencia.normal(c.tratamiento)
            if f and (f in p or p in f):
                if c.respuesta == "rechaza":
                    return f"{producto} (el paciente retiró su consentimiento)"
                hasta = vigencia.vigente_hasta(c.tipo, c.tratamiento, c.fecha_firma)
                return None if hasta is None or hasta > momento else f"{producto} (la carta venció; firma una nueva)"
        return producto

    faltan = sorted({x for x in (problema(p) for p in productos) if x})
    if faltan:
        raise HTTPException(409, f"Falta el consentimiento firmado del paciente para: {', '.join(faltan)}")


def guardar_version_historia(db: Session, historia: HistoriaClinica, usuario: Usuario, cambios: dict) -> list[str]:
    """Antes de modificar la historia clínica, guarda una copia completa de cómo estaba (NOM-004: lo registrado no
    se pierde). Regresa los campos que de verdad cambian; si ninguno cambia, no guarda nada."""
    from app.schemas import HistoriaOut  # aquí para no cargar los esquemas al importar utils

    anterior = HistoriaOut.model_validate(historia).model_dump(mode="json", exclude={"medico"})
    campos = [k for k, v in cambios.items() if anterior.get(k) != v]
    if campos:
        db.add(HistoriaClinicaVersion(historia_id=historia.id, paciente_id=historia.paciente_id, usuario_id=usuario.id,
                                      campos=campos, datos=anterior))
    return campos


# Una misma consulta repetida en este lapso no se vuelve a anotar (abrir el expediente pide varias cosas a la vez
# y cada pantalla se recarga; sin esto, un paciente en 10 minutos llenaba la bitácora con 137 "Consultó").
VENTANA_CONSULTAS = timedelta(minutes=10)


def registrar(db: Session, usuario: Usuario, accion: str, tabla: str, registro_id: int | None = None,
              paciente_id: int | None = None, detalle: dict | None = None) -> None:
    """Agrega un renglón a la bitácora (quién consultó, agregó o modificó qué). No guarda valores clínicos.
    Las altas y modificaciones se anotan siempre; una consulta simple (sin detalle) no se repite si el mismo
    usuario ya consultó lo mismo en los últimos 10 minutos. Las consultas con detalle (PDF, modo captura) sí."""
    if accion == "consulta" and detalle is None:
        ya = db.scalar(select(Bitacora.id).where(
            Bitacora.usuario_id == usuario.id, Bitacora.accion == "consulta", Bitacora.tabla == tabla,
            Bitacora.paciente_id.is_(None) if paciente_id is None else Bitacora.paciente_id == paciente_id,
            Bitacora.registro_id.is_(None) if registro_id is None else Bitacora.registro_id == registro_id,
            # detalle=None se guarda como null de JSON (no NULL de SQL): coalesce cubre los dos casos.
            func.coalesce(func.jsonb_typeof(Bitacora.detalle), "null") == "null",
            Bitacora.fecha > func.now() - VENTANA_CONSULTAS,
        ).limit(1))
        if ya is not None:
            return
    db.add(Bitacora(usuario_id=usuario.id, paciente_id=paciente_id, accion=accion, tabla=tabla,
                    registro_id=registro_id, detalle=detalle))


def _comparable(valor):
    """Mismo valor, mismo resultado: '2026-12-06' y date(2026, 12, 6), 62 y Decimal('62.0')."""
    if isinstance(valor, (date, datetime)):
        return valor.isoformat()
    if isinstance(valor, (int, float, Decimal)) and not isinstance(valor, bool):
        return float(valor)
    if isinstance(valor, dict):
        return {k: _comparable(v) for k, v in valor.items()}
    if isinstance(valor, (list, tuple)):
        return [_comparable(v) for v in valor]
    return valor


def aplicar_cambios(obj, datos: dict, no_nulos: tuple[str, ...] = ()) -> list[str]:
    """Aplica un PATCH parcial y regresa los campos que de verdad cambiaron (la pantalla manda el formulario
    completo; la bitácora solo debe nombrar lo que el médico modificó)."""
    cambiados = []
    for campo, valor in datos.items():
        if valor is None and campo in no_nulos:
            raise HTTPException(422, f"'{campo}' no puede ser nulo")
        if _comparable(getattr(obj, campo, None)) != _comparable(valor):
            cambiados.append(campo)
        setattr(obj, campo, valor)
    return cambiados
