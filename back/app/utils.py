import unicodedata

from fastapi import HTTPException
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models import Bitacora, Consentimiento, Paciente, Usuario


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


def _normal(texto: str) -> str:
    """'Toxina Botulínica ' -> 'toxina botulinica' (sin acentos ni mayúsculas) para comparar nombres de tratamiento."""
    sin_acentos = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode()
    return " ".join(sin_acentos.lower().split())


def exigir_consentimiento_tratamiento(db: Session, paciente_id: int, productos: list[str]) -> None:
    """409 si algún procedimiento no tiene carta de consentimiento firmada (una por tratamiento).

    La carta cubre el procedimiento cuando su nombre está contenido en el del procedimiento o al revés
    ('Toxina botulínica' cubre 'Toxina botulínica tipo A').
    """
    firmados = [_normal(t) for t in db.scalars(
        select(Consentimiento.tratamiento).where(
            Consentimiento.paciente_id == paciente_id, Consentimiento.tipo == "tratamiento",
            Consentimiento.tratamiento.is_not(None),
            or_(Consentimiento.respuesta.is_(None), Consentimiento.respuesta == "acepta"),
        ))]
    faltan = sorted({p for p in productos
                     if not any(f and (f in _normal(p) or _normal(p) in f) for f in firmados)})
    if faltan:
        raise HTTPException(409, f"Falta el consentimiento firmado del paciente para: {', '.join(faltan)}")


def registrar(db: Session, usuario: Usuario, accion: str, tabla: str, registro_id: int | None = None,
              paciente_id: int | None = None, detalle: dict | None = None) -> None:
    """Agrega un renglón a la bitácora (quién consultó, agregó o modificó qué). No guarda valores clínicos."""
    db.add(Bitacora(usuario_id=usuario.id, paciente_id=paciente_id, accion=accion, tabla=tabla,
                    registro_id=registro_id, detalle=detalle))


def aplicar_cambios(obj, datos: dict, no_nulos: tuple[str, ...] = ()) -> list[str]:
    """Aplica un PATCH parcial y regresa los nombres de los campos tocados."""
    for campo, valor in datos.items():
        if valor is None and campo in no_nulos:
            raise HTTPException(422, f"'{campo}' no puede ser nulo")
        setattr(obj, campo, valor)
    return list(datos)
