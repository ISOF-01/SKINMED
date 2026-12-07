import hmac
import os
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import correo, recordatorios
from app.database import get_db
from app.models import Bitacora, Cita, Usuario
from app.schemas import BitacoraOut, CitaIn, CitaOut, CitaUpdate, RecordatoriosConfigOut, RecordatoriosOut
from app.security import medico_actual, usuario_actual
from app.utils import aplicar_cambios, exigir_fecha_no_pasada, fin_de_hoy, obtener_paciente, registrar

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
    _: Usuario = Depends(medico_actual),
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
def revaloraciones_pendientes(db: Session = Depends(get_db), _: Usuario = Depends(medico_actual)):
    return db.scalars(select(Cita).where(Cita.tipo == "revaloracion", Cita.estado == "programada")
                      .order_by(Cita.fecha_hora, Cita.id)).all()


@router.post("/citas", response_model=CitaOut, status_code=201, summary="Agenda una cita o revaloración")
def crear_cita(datos: CitaIn, db: Session = Depends(get_db), usuario: Usuario = Depends(medico_actual)):
    obtener_paciente(db, datos.paciente_id, escritura=True)
    exigir_fecha_no_pasada(datos.fecha_hora)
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
                usuario: Usuario = Depends(medico_actual)):
    cita = db.get(Cita, cita_id)
    if cita is None:
        raise HTTPException(404, "Cita no encontrada")
    cambios = datos.model_dump(exclude_unset=True)
    if cambios.get("fecha_hora") not in (None, cita.fecha_hora):
        exigir_fecha_no_pasada(cambios["fecha_hora"])
    if cambios.get("estado") == "atendida" and cambios.get("fecha_hora", cita.fecha_hora) >= fin_de_hoy():
        raise HTTPException(409, "No se puede marcar como atendida una cita de un día que todavía no llega")
    # Si se reprograma una cita ya avisada, el paciente debe recibir el recordatorio de la nueva fecha.
    if (cita.recordatorio_enviado and cambios.get("fecha_hora") not in (None, cita.fecha_hora)
            and "recordatorio_enviado" not in cambios):
        cambios["recordatorio_enviado"] = False
    campos = aplicar_cambios(cita, cambios, ("fecha_hora", "tipo", "estado", "recordatorio_enviado"))
    if campos:
        registrar(db, usuario, "modificacion", "citas", cita.id, cita.paciente_id, {"campos": campos})
    db.commit()
    return cita


# ---------- Recordatorios por Gmail ----------
def _exigir_gmail() -> None:
    if not correo.configurado():
        # El médico ve este mensaje: sin nombres de variables. Cómo activarlos está en back/README.md.
        raise HTTPException(503, "Los recordatorios por correo no están activados en este consultorio")


@router.get("/citas/recordatorios/configuracion", response_model=RecordatoriosConfigOut,
            summary="Si los recordatorios por Gmail están activos (son opcionales; sin Gmail no se ofrecen)")
def configuracion_recordatorios(_: Usuario = Depends(medico_actual)):
    return RecordatoriosConfigOut(activos=correo.configurado())


@router.post("/citas/recordatorios/enviar", response_model=RecordatoriosOut,
             summary="Envía por Gmail los recordatorios pendientes de las citas de las próximas horas "
                     "(RECORDATORIO_HORAS_ANTES, 24 por defecto). El backend también lo hace solo cada 15 minutos")
def enviar_recordatorios(db: Session = Depends(get_db), usuario: Usuario = Depends(medico_actual)):
    _exigir_gmail()
    return recordatorios.enviar_pendientes(db, usuario)


@router.get("/citas/recordatorios/cron", response_model=RecordatoriosOut, include_in_schema=False)
def recordatorios_cron(request: Request, db: Session = Depends(get_db)):
    """Para servidores que no están siempre encendidos (p. ej. Vercel): un cron llama aquí cada hora con
    `Authorization: Bearer <CRON_SECRET>`. Sin CRON_SECRET definido, la ruta no existe (404)."""
    secreto = os.getenv("CRON_SECRET", "")
    if not secreto:
        raise HTTPException(404, "Not Found")
    if not hmac.compare_digest(request.headers.get("authorization", ""), f"Bearer {secreto}"):
        raise HTTPException(401, "Token del cron inválido")
    _exigir_gmail()
    return recordatorios.enviar_pendientes(db)


@router.post("/citas/{cita_id}/recordatorio", response_model=CitaOut,
             summary="Envía ahora por Gmail el recordatorio de una cita (o lo reenvía). 409 si el paciente no tiene "
                     "correo o la cita no está programada; 502 si Gmail no lo acepta")
def enviar_recordatorio(cita_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(medico_actual)):
    _exigir_gmail()
    cita = db.get(Cita, cita_id)
    if cita is None:
        raise HTTPException(404, "Cita no encontrada")
    if cita.estado != "programada" or cita.fecha_hora <= datetime.now(timezone.utc):
        raise HTTPException(409, "Solo se envían recordatorios de citas programadas que no han pasado")
    obtener_paciente(db, cita.paciente_id, escritura=True)
    try:
        recordatorios.enviar_recordatorio(db, cita, usuario)
    except recordatorios.SinCorreo:
        raise HTTPException(409, "El paciente no tiene correo registrado: agrégalo en su ficha")
    except correo.ErrorDeEnvio as e:
        raise HTTPException(502, f"Gmail no aceptó el correo. {e}")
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
