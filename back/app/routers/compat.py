import uuid
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app import storage
from app.database import get_db
from app.models import Cita, Fotografia, SesionFoto, Usuario
from app.routers.archivos import MAX_FOTO, galeria, ver_foto
from app.routers.clinico import _historia, crear_historia, crear_nota, editar_historia, listar_notas
from app.routers.pacientes import editar as editar_paciente
from app.routers.usuarios import editar_usuario
from app.schemas import (
    CitaOut,
    HistoriaIn,
    HistoriaOut,
    NotaIn,
    NotaOut,
    PacienteOut,
    PacienteUpdate,
    SesionFotoOut,
    UsuarioOut,
    UsuarioUpdate,
    VerificarIn,
)
from app.security import hash_password, usuario_actual, verify_password
from app.utils import exigir_autorizacion_fotos, obtener_paciente, registrar

router = APIRouter(tags=["Compatibilidad Repo"])


class ContrasenaUpdate(BaseModel):
    contraseña: str = Field(min_length=8, max_length=72)


@router.put("/usuarios/{usuario_id}", response_model=UsuarioOut)
def put_usuario(
    usuario_id: int,
    datos: UsuarioUpdate,
    db: Session = Depends(get_db),
    actual: Usuario = Depends(usuario_actual),
):
    return editar_usuario(usuario_id, datos, db, actual)


@router.put("/usuarios/{usuario_id}/contrasena", response_model=UsuarioOut)
def put_contrasena(
    usuario_id: int,
    datos: ContrasenaUpdate,
    db: Session = Depends(get_db),
    actual: Usuario = Depends(usuario_actual),
):
    if usuario_id != actual.id:
        raise HTTPException(403, "Solo puedes editar tu propio perfil")
    actual.password_hash = hash_password(datos.contraseña)
    registrar(db, actual, "modificacion", "usuarios", actual.id, detalle={"campos": ["contraseña"]})
    db.commit()
    return actual


@router.put("/pacientes/{paciente_id}/historia-clinica", response_model=HistoriaOut)
def put_historia(
    paciente_id: int,
    datos: HistoriaIn,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(usuario_actual),
):
    if _historia(db, paciente_id) is None:
        return crear_historia(paciente_id, datos, db, usuario)
    return editar_historia(paciente_id, datos, db, usuario)


@router.get("/pacientes/{paciente_id}/consultas", response_model=list[NotaOut])
def listar_consultas(
    paciente_id: int,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(usuario_actual),
):
    return listar_notas(paciente_id, db, usuario)


@router.post("/pacientes/{paciente_id}/consultas", response_model=NotaOut, status_code=201)
def crear_consulta(
    paciente_id: int,
    datos: NotaIn,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(usuario_actual),
):
    return crear_nota(paciente_id, datos, db, usuario)


@router.get("/citas/revaloraciones-pendientes", response_model=list[CitaOut])
def revaloraciones_pendientes(
    db: Session = Depends(get_db),
    _: Usuario = Depends(usuario_actual),
):
    stmt = (
        select(Cita)
        .where(Cita.tipo == "revaloracion", Cita.estado == "programada")
        .order_by(Cita.fecha_hora, Cita.id)
    )
    return db.scalars(stmt).all()


@router.get("/pacientes/{paciente_id}/sesiones-fotos", response_model=list[SesionFotoOut])
def listar_sesiones_fotos(
    paciente_id: int,
    angulo: Literal["frente", "perfil_derecho", "perfil_izquierdo"] | None = Query(None),
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(usuario_actual),
):
    sesiones = galeria(paciente_id, db, usuario)
    if angulo:
        for sesion in sesiones:
            sesion.fotografias = [foto for foto in sesion.fotografias if foto.angulo == angulo]
    return sesiones


@router.post("/pacientes/{paciente_id}/sesiones-fotos", response_model=SesionFotoOut, status_code=201)
async def crear_sesion_con_fotos(
    paciente_id: int,
    frente: UploadFile | None = File(None),
    perfil_derecho: UploadFile | None = File(None),
    perfil_izquierdo: UploadFile | None = File(None),
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(usuario_actual),
):
    obtener_paciente(db, paciente_id, escritura=True)
    exigir_autorizacion_fotos(db, paciente_id)

    archivos = [("frente", frente), ("perfil_derecho", perfil_derecho), ("perfil_izquierdo", perfil_izquierdo)]
    enviados = [(angulo, archivo) for angulo, archivo in archivos if archivo is not None]
    if not enviados:
        raise HTTPException(422, "Debes enviar al menos una fotografía")

    sesion = SesionFoto(paciente_id=paciente_id, medico_id=usuario.id)
    db.add(sesion)
    db.flush()

    for angulo, archivo in enviados:
        contenido = await archivo.read(MAX_FOTO + 1)
        if len(contenido) > MAX_FOTO:
            raise HTTPException(413, f"La foto '{angulo}' excede 10 MB")
        extension = storage.extension_de(contenido)
        if extension is None:
            raise HTTPException(422, f"La foto '{angulo}' debe ser JPG o PNG")
        ruta = f"fotos/{paciente_id}/{sesion.id}/{angulo}.{extension}"
        await run_in_threadpool(storage.guardar, ruta, contenido)  # la subida al bucket no bloquea al servidor
        db.add(Fotografia(sesion_id=sesion.id, angulo=angulo, ruta_archivo=ruta))

    registrar(db, usuario, "alta", "sesiones_foto", sesion.id, paciente_id)
    db.commit()
    return db.scalar(
        select(SesionFoto)
        .where(SesionFoto.id == sesion.id)
        .options(selectinload(SesionFoto.fotografias))
        .execution_options(populate_existing=True)
    )


@router.get("/fotos/{foto_id}")
def ver_foto_alias(
    foto_id: int,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(usuario_actual),
):
    return ver_foto(foto_id, db, usuario)


@router.post("/captura/sesiones/{paciente_id}/iniciar", status_code=201)
def iniciar_captura(
    paciente_id: int,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(usuario_actual),
):
    paciente = obtener_paciente(db, paciente_id, escritura=True)
    sesion_token = uuid.uuid4().hex
    registrar(db, usuario, "consulta", "pacientes", paciente.id, paciente.id, {"modo_captura": "inicio"})
    db.commit()
    return {"sesion_id": f"{paciente.id}-{sesion_token}", "paciente": PacienteOut.model_validate(paciente)}


@router.put("/captura/sesiones/{sesion_id}/ficha", response_model=PacienteOut)
def guardar_ficha_captura(
    sesion_id: str,
    datos: PacienteUpdate,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(usuario_actual),
):
    try:
        paciente_id = int(sesion_id.split("-", 1)[0])
    except ValueError:
        raise HTTPException(422, "sesion_id inválido")
    return editar_paciente(paciente_id, datos, db, usuario)


@router.post("/captura/sesiones/{sesion_id}/finalizar")
def finalizar_captura(
    sesion_id: str,
    datos: VerificarIn,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(usuario_actual),
):
    if not verify_password(datos.contraseña, usuario.password_hash):
        raise HTTPException(403, "Contraseña incorrecta")
    try:
        paciente_id = int(sesion_id.split("-", 1)[0])
    except ValueError:
        raise HTTPException(422, "sesion_id inválido")
    registrar(db, usuario, "modificacion", "pacientes", paciente_id, paciente_id, {"modo_captura": "fin"})
    db.commit()
    return {"finalizada": True, "paciente_id": paciente_id}
