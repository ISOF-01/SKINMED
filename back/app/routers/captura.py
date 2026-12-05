"""Modo captura: el médico entrega la tablet al paciente para que revise su ficha y firme, y la recupera con su contraseña."""
import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Usuario
from app.routers.pacientes import editar as editar_paciente
from app.schemas import PacienteOut, PacienteUpdate, VerificarIn
from app.security import usuario_actual, verify_password
from app.utils import obtener_paciente, registrar

router = APIRouter(prefix="/captura/sesiones", tags=["Modo captura"])


def _paciente_de(sesion_id: str) -> int:
    """El sesion_id es '<paciente_id>-<token>'."""
    try:
        return int(sesion_id.split("-", 1)[0])
    except ValueError:
        raise HTTPException(422, "sesion_id inválido")


@router.post("/{paciente_id}/iniciar", status_code=201, summary="El médico entrega la tablet al paciente")
def iniciar_captura(paciente_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(usuario_actual)):
    paciente = obtener_paciente(db, paciente_id, escritura=True)
    registrar(db, usuario, "consulta", "pacientes", paciente.id, paciente.id, {"modo_captura": "inicio"})
    db.commit()
    return {"sesion_id": f"{paciente.id}-{uuid.uuid4().hex}", "paciente": PacienteOut.model_validate(paciente)}


@router.put("/{sesion_id}/ficha", response_model=PacienteOut, summary="El paciente guarda los cambios de su ficha")
def guardar_ficha_captura(sesion_id: str, datos: PacienteUpdate, db: Session = Depends(get_db),
                          usuario: Usuario = Depends(usuario_actual)):
    return editar_paciente(_paciente_de(sesion_id), datos, db, usuario)


@router.post("/{sesion_id}/finalizar",
             summary="El médico recupera la tablet con su contraseña (403 si no coincide)")
def finalizar_captura(sesion_id: str, datos: VerificarIn, db: Session = Depends(get_db),
                      usuario: Usuario = Depends(usuario_actual)):
    if not verify_password(datos.contraseña, usuario.password_hash):
        raise HTTPException(403, "Contraseña incorrecta")
    paciente_id = _paciente_de(sesion_id)
    registrar(db, usuario, "modificacion", "pacientes", paciente_id, paciente_id, {"modo_captura": "fin"})
    db.commit()
    return {"finalizada": True, "paciente_id": paciente_id}
