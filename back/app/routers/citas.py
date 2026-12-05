from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Bitacora, Cita, Usuario
from app.schemas import BitacoraOut, CitaIn, CitaOut, CitaUpdate
from app.security import usuario_actual
from app.utils import aplicar_cambios, obtener_paciente, registrar

router = APIRouter(tags=["Agenda y bitácora"])


@router.get("/citas", response_model=list[CitaOut], summary="Agenda: citas filtradas por fechas, médico, paciente o estado")
def listar_citas(
    desde: datetime | None = None,
    hasta: datetime | None = None,
    medico_id: int | None = None,
    paciente_id: int | None = None,
    estado: Literal["programada", "atendida", "cancelada"] | None = None,
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    _: Usuario = Depends(usuario_actual),
):
    stmt = select(Cita)
    if desde:
        stmt = stmt.where(Cita.fecha_hora >= desde)
    if hasta:
        stmt = stmt.where(Cita.fecha_hora <= hasta)
    if medico_id:
        stmt = stmt.where(Cita.medico_id == medico_id)
    if paciente_id:
        stmt = stmt.where(Cita.paciente_id == paciente_id)
    if estado:
        stmt = stmt.where(Cita.estado == estado)
    return db.scalars(stmt.order_by(Cita.fecha_hora, Cita.id).limit(limit).offset(offset)).all()


@router.get("/citas/revaloraciones-pendientes", response_model=list[CitaOut],
            summary="Panel principal: revaloraciones programadas que todavía no se atienden")
def revaloraciones_pendientes(db: Session = Depends(get_db), _: Usuario = Depends(usuario_actual)):
    return db.scalars(select(Cita).where(Cita.tipo == "revaloracion", Cita.estado == "programada")
                      .order_by(Cita.fecha_hora, Cita.id)).all()


@router.post("/citas", response_model=CitaOut, status_code=201, summary="Agenda una cita o revaloración")
def crear_cita(datos: CitaIn, db: Session = Depends(get_db), usuario: Usuario = Depends(usuario_actual)):
    obtener_paciente(db, datos.paciente_id, escritura=True)
    medico_id = datos.medico_id or usuario.id
    medico = db.get(Usuario, medico_id)
    if medico is None or not medico.activo:
        raise HTTPException(422, "El médico no existe o está inactivo")
    cita = Cita(paciente_id=datos.paciente_id, medico_id=medico_id, fecha_hora=datos.fecha_hora,
                tipo=datos.tipo, notas=datos.notas)
    db.add(cita)
    db.flush()
    db.refresh(cita)
    registrar(db, usuario, "alta", "citas", cita.id, cita.paciente_id)
    db.commit()
    return cita


@router.patch("/citas/{cita_id}", response_model=CitaOut, summary="Reprograma, cancela o marca como atendida una cita")
def editar_cita(cita_id: int, datos: CitaUpdate, db: Session = Depends(get_db),
                usuario: Usuario = Depends(usuario_actual)):
    cita = db.get(Cita, cita_id)
    if cita is None:
        raise HTTPException(404, "Cita no encontrada")
    campos = aplicar_cambios(cita, datos.model_dump(exclude_unset=True),
                             ("fecha_hora", "tipo", "estado", "recordatorio_enviado"))
    if campos:
        registrar(db, usuario, "modificacion", "citas", cita.id, cita.paciente_id, {"campos": campos})
    db.commit()
    return cita


@router.get("/bitacora", response_model=list[BitacoraOut],
            summary="Bitácora de cambios: quién consultó, agregó o modificó qué (más reciente primero)")
def bitacora(
    paciente_id: int | None = None,
    usuario_id: int | None = None,
    accion: Literal["consulta", "alta", "modificacion"] | None = None,
    desde: datetime | None = None,
    hasta: datetime | None = None,
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    _: Usuario = Depends(usuario_actual),
):
    stmt = select(Bitacora)
    if paciente_id:
        stmt = stmt.where(Bitacora.paciente_id == paciente_id)
    if usuario_id:
        stmt = stmt.where(Bitacora.usuario_id == usuario_id)
    if accion:
        stmt = stmt.where(Bitacora.accion == accion)
    if desde:
        stmt = stmt.where(Bitacora.fecha >= desde)
    if hasta:
        stmt = stmt.where(Bitacora.fecha <= hasta)
    return db.scalars(stmt.order_by(Bitacora.fecha.desc(), Bitacora.id.desc()).limit(limit).offset(offset)).all()
