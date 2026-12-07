"""Modo captura: el médico entrega la tablet al paciente para que revise su ficha y firme, y la recupera con su contraseña."""
import hashlib
import hmac
import time
import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app import intentos
from app.database import get_db
from app.models import HistoriaClinica, Usuario
from app.routers.clinico import _historia
from app.routers.pacientes import editar as editar_paciente
from app.schemas import AntecedentesCapturaIn, HistoriaOut, PacienteOut, PacienteUpdate, VerificarIn
from app.security import SECRET_KEY, medico_actual, verify_password
from app.utils import aplicar_cambios, guardar_version_historia, obtener_paciente, registrar

router = APIRouter(prefix="/captura/sesiones", tags=["Modo captura"])


# Una captura dura minutos; con esto basta aunque el paciente tarde o la tablet se quede esperando.
DURACION_SEGUNDOS = 3 * 60 * 60


def _firma(paciente_id: int, medico_id: int, vence: int, nonce: str) -> str:
    mensaje = f"captura|{paciente_id}|{medico_id}|{vence}|{nonce}".encode()
    return hmac.new(SECRET_KEY.encode(), mensaje, hashlib.sha256).hexdigest()[:32]


def _nueva_sesion(paciente_id: int, medico_id: int) -> str:
    """'<paciente_id>-<vence>-<nonce>-<firma>'. La firma ata la sesión al paciente, al médico que entregó
    la tablet y a su vencimiento: no se puede inventar ni cambiar de paciente sin la SECRET_KEY."""
    vence = int(time.time()) + DURACION_SEGUNDOS
    nonce = uuid.uuid4().hex
    return f"{paciente_id}-{vence}-{nonce}-{_firma(paciente_id, medico_id, vence, nonce)}"


def _paciente_de(sesion_id: str) -> int:
    """Solo lee el paciente, sin validar la sesión (para la salida, que ya protege la contraseña)."""
    try:
        return int(sesion_id.split("-", 1)[0])
    except ValueError:
        raise HTTPException(422, "sesion_id inválido")


def _paciente_de_sesion_valida(sesion_id: str, usuario: Usuario) -> int:
    """Paciente de una sesión emitida por este servidor, a este médico, y que no ha vencido."""
    partes = sesion_id.split("-")
    if len(partes) != 4 or not partes[0].isdigit() or not partes[1].isdigit():
        raise HTTPException(422, "sesion_id inválido")
    paciente_id, vence, nonce, firma = int(partes[0]), int(partes[1]), partes[2], partes[3]
    if not hmac.compare_digest(firma, _firma(paciente_id, usuario.id, vence, nonce)):
        raise HTTPException(403, "La sesión de captura no es válida")
    if vence < time.time():
        raise HTTPException(403, "La sesión de captura venció. El médico debe iniciarla de nuevo")
    return paciente_id


@router.post("/{paciente_id}/iniciar", status_code=201, summary="El médico entrega la tablet al paciente")
def iniciar_captura(paciente_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(medico_actual)):
    paciente = obtener_paciente(db, paciente_id, escritura=True)
    registrar(db, usuario, "consulta", "pacientes", paciente.id, paciente.id, {"modo_captura": "inicio"})
    db.commit()
    return {"sesion_id": _nueva_sesion(paciente.id, usuario.id), "paciente": PacienteOut.model_validate(paciente)}


@router.put("/{sesion_id}/ficha", response_model=PacienteOut, summary="El paciente guarda los cambios de su ficha")
def guardar_ficha_captura(sesion_id: str, datos: PacienteUpdate, db: Session = Depends(get_db),
                          usuario: Usuario = Depends(medico_actual)):
    return editar_paciente(_paciente_de_sesion_valida(sesion_id, usuario), datos, db, usuario)


@router.put("/{sesion_id}/antecedentes", response_model=HistoriaOut,
            summary="El paciente contesta sus antecedentes (paso 2 de la ficha)")
def guardar_antecedentes_captura(sesion_id: str, datos: AntecedentesCapturaIn, db: Session = Depends(get_db),
                                 usuario: Usuario = Depends(medico_actual)):
    """Guarda en la historia clínica solo las secciones enviadas. Si el paciente aún no tiene historia, la crea
    a nombre del médico que entregó la tablet; el médico completa la exploración y el diagnóstico después."""
    paciente_id = _paciente_de_sesion_valida(sesion_id, usuario)
    obtener_paciente(db, paciente_id, escritura=True)
    cambios = datos.model_dump(mode="json", exclude_unset=True)
    historia = _historia(db, paciente_id)
    if historia is None:
        historia = HistoriaClinica(**cambios, paciente_id=paciente_id, medico_id=usuario.id)
        db.add(historia)
        db.flush()
        registrar(db, usuario, "alta", "historias_clinicas", historia.id, paciente_id, {"modo_captura": True})
    else:
        guardar_version_historia(db, historia, usuario, cambios)  # antes de cambiar: cómo estaba
        campos = aplicar_cambios(historia, cambios)
        if campos:
            registrar(db, usuario, "modificacion", "historias_clinicas", historia.id, paciente_id,
                      {"campos": campos, "modo_captura": True})
    db.commit()
    return _historia(db, paciente_id)


@router.post("/{sesion_id}/finalizar",
             summary="El médico recupera la tablet con su contraseña (403 si no coincide)")
def finalizar_captura(sesion_id: str, datos: VerificarIn, db: Session = Depends(get_db),
                      usuario: Usuario = Depends(medico_actual)):
    # El paciente tiene la tablet: no puede probar contraseñas del médico sin límite.
    llave = f"contrasena:{usuario.id}"
    intentos.revisar(llave)
    if not verify_password(datos.contraseña, usuario.password_hash):
        intentos.fallo(llave)
        raise HTTPException(403, "Contraseña incorrecta")
    intentos.acierto(llave)
    # Aquí no se exige que la sesión sea válida ni vigente: la contraseña ya protege la salida, y el médico
    # nunca debe quedarse sin poder recuperar la tablet (sesión vencida o abierta antes de un despliegue).
    paciente_id = _paciente_de(sesion_id)
    registrar(db, usuario, "modificacion", "pacientes", paciente_id, paciente_id, {"modo_captura": "fin"})
    db.commit()
    return {"finalizada": True, "paciente_id": paciente_id}
