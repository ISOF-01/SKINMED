"""Modo captura: el médico entrega la tablet al paciente para que revise su ficha y firme, y la recupera con su contraseña."""
import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app import intentos
from app.database import get_db
from app.models import HistoriaClinica, Usuario
from app.routers.clinico import _historia
from app.routers.pacientes import editar as editar_paciente
from app.schemas import AntecedentesCapturaIn, HistoriaOut, PacienteOut, PacienteUpdate, VerificarIn
from app.security import medico_actual, verify_password
from app.utils import aplicar_cambios, guardar_version_historia, obtener_paciente, registrar

router = APIRouter(prefix="/captura/sesiones", tags=["Modo captura"])


def _paciente_de(sesion_id: str) -> int:
    """El sesion_id es '<paciente_id>-<token>'."""
    try:
        return int(sesion_id.split("-", 1)[0])
    except ValueError:
        raise HTTPException(422, "sesion_id inválido")


@router.post("/{paciente_id}/iniciar", status_code=201, summary="El médico entrega la tablet al paciente")
def iniciar_captura(paciente_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(medico_actual)):
    paciente = obtener_paciente(db, paciente_id, escritura=True)
    registrar(db, usuario, "consulta", "pacientes", paciente.id, paciente.id, {"modo_captura": "inicio"})
    db.commit()
    return {"sesion_id": f"{paciente.id}-{uuid.uuid4().hex}", "paciente": PacienteOut.model_validate(paciente)}


@router.put("/{sesion_id}/ficha", response_model=PacienteOut, summary="El paciente guarda los cambios de su ficha")
def guardar_ficha_captura(sesion_id: str, datos: PacienteUpdate, db: Session = Depends(get_db),
                          usuario: Usuario = Depends(medico_actual)):
    return editar_paciente(_paciente_de(sesion_id), datos, db, usuario)


@router.put("/{sesion_id}/antecedentes", response_model=HistoriaOut,
            summary="El paciente contesta sus antecedentes (paso 2 de la ficha)")
def guardar_antecedentes_captura(sesion_id: str, datos: AntecedentesCapturaIn, db: Session = Depends(get_db),
                                 usuario: Usuario = Depends(medico_actual)):
    """Guarda en la historia clínica solo las secciones enviadas. Si el paciente aún no tiene historia, la crea
    a nombre del médico que entregó la tablet; el médico completa la exploración y el diagnóstico después."""
    paciente_id = _paciente_de(sesion_id)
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
    paciente_id = _paciente_de(sesion_id)
    registrar(db, usuario, "modificacion", "pacientes", paciente_id, paciente_id, {"modo_captura": "fin"})
    db.commit()
    return {"finalizada": True, "paciente_id": paciente_id}
