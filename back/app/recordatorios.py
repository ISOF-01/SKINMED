"""Recordatorios de citas por correo (Gmail).

- Automático: mientras el backend está corriendo, cada RECORDATORIOS_CADA_MINUTOS (15) revisa las citas
  programadas de las próximas RECORDATORIO_HORAS_ANTES (24) horas que aún no tienen recordatorio, y le
  escribe al paciente. Se apaga con RECORDATORIOS_AUTOMATICOS=0.
- Manual: POST /citas/recordatorios/enviar (todas las pendientes) y POST /citas/{id}/recordatorio (una).

Cada recordatorio enviado marca la cita (recordatorio_enviado = true) y queda en la bitácora.
El correo no lleva notas ni datos clínicos: solo fecha, hora, tipo de cita y médico.
"""
import asyncio
import html
import logging
import os
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import correo
from app.database import SessionLocal
from app.models import Cita, Paciente, Usuario
from app.utils import registrar

log = logging.getLogger("uvicorn.error")

ZONA = ZoneInfo("America/Mazatlan")
DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre",
         "noviembre", "diciembre"]
TIPO = {"consulta": "consulta", "revaloracion": "revaloración"}


class SinCorreo(Exception):
    """El paciente no tiene correo registrado."""


def horas_antes() -> int:
    return int(os.getenv("RECORDATORIO_HORAS_ANTES", "24"))


def automatico_activo() -> bool:
    return correo.configurado() and os.getenv("RECORDATORIOS_AUTOMATICOS", "1") != "0"


def fecha_legible(momento: datetime) -> str:
    """'lunes 7 de diciembre a las 10:30 a. m.' en hora de Sinaloa."""
    local = momento.astimezone(ZONA)
    hora = local.hour % 12 or 12
    sufijo = "a. m." if local.hour < 12 else "p. m."
    return f"{DIAS[local.weekday()]} {local.day} de {MESES[local.month - 1]} a las {hora}:{local.minute:02d} {sufijo}"


def mensaje(cita: Cita, paciente: Paciente, medico: Usuario | None) -> tuple[str, str, str]:
    """(asunto, texto plano, html) del recordatorio."""
    consultorio = os.getenv("CONSULTORIO_NOMBRE", "SKINMED")
    direccion = os.getenv("CONSULTORIO_DIRECCION", "").strip()
    telefono = os.getenv("CONSULTORIO_TELEFONO", "").strip()
    cuando = fecha_legible(cita.fecha_hora)
    con_quien = f", con {medico.nombre}" if medico else ""
    asunto = f"Recordatorio de tu cita en {consultorio}: {cuando.split(' a las ')[0]}"

    tipo = TIPO.get(cita.tipo, "cita")
    cambios = (f"Si necesitas cambiarla o cancelarla, llámanos al {telefono}." if telefono
               else "Si necesitas cambiarla o cancelarla, responde a este correo.")

    lineas = [f"Hola, {paciente.nombre}:", "", f"Te recordamos tu {tipo} en {consultorio} el {cuando}{con_quien}."]
    if direccion:
        lineas.append(f"Dirección: {direccion}")
    lineas += ["", cambios, "", f"Te esperamos. — {consultorio}"]
    texto = "\n".join(lineas)

    e = html.escape
    renglon_direccion = f'<br><span style="font-size:14px">{e(direccion)}</span>' if direccion else ""
    cuerpo_html = (
        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#1f2937;max-width:520px">'
        f"<p>Hola, {e(paciente.nombre)}:</p>"
        f"<p>Te recordamos tu <strong>{e(tipo)}</strong> en {e(consultorio)}:</p>"
        '<p style="font-size:17px;padding:12px 16px;background:#f3f4f6;border-radius:8px">'
        f"<strong>{e(cuando[0].upper() + cuando[1:])}</strong>{e(con_quien)}{renglon_direccion}</p>"
        f"<p>{e(cambios)}</p>"
        f"<p>Te esperamos.<br>— {e(consultorio)}</p>"
        "</div>"
    )
    return asunto, texto, cuerpo_html


def enviar_recordatorio(db: Session, cita: Cita, usuario: Usuario | None = None) -> None:
    """Envía el recordatorio de una cita y la marca. `usuario` = quien lo pidió (None = envío automático).
    No hace commit: el que llama decide. Lanza SinCorreo, correo.CorreoNoConfigurado o correo.ErrorDeEnvio."""
    paciente = db.get(Paciente, cita.paciente_id)
    if paciente is None or not (paciente.correo or "").strip():
        raise SinCorreo()
    medico = db.get(Usuario, cita.medico_id)
    asunto, texto, cuerpo_html = mensaje(cita, paciente, medico)
    correo.enviar(paciente.correo.strip(), asunto, texto, cuerpo_html)
    cita.recordatorio_enviado = True
    # La bitácora pide un usuario: en el envío automático queda a nombre del médico de la cita.
    registrar(db, usuario or medico, "modificacion", "citas", cita.id, cita.paciente_id,
              {"campos": ["recordatorio_enviado"], "recordatorio": "manual" if usuario else "automatico"})


def enviar_pendientes(db: Session, usuario: Usuario | None = None, ahora: datetime | None = None) -> dict[str, int]:
    """Envía los recordatorios de las citas programadas de las próximas horas que aún no lo tienen.
    Cada cita se bloquea mientras se envía (FOR UPDATE SKIP LOCKED): dos procesos nunca mandan el mismo."""
    ahora = ahora or datetime.now(timezone.utc)
    limite = ahora + timedelta(hours=horas_antes())
    ids = db.scalars(
        select(Cita.id).join(Paciente, Paciente.id == Cita.paciente_id)
        .where(Cita.estado == "programada", Cita.recordatorio_enviado.is_(False),
               Cita.fecha_hora > ahora, Cita.fecha_hora <= limite, Paciente.activo.is_(True))
        .order_by(Cita.fecha_hora, Cita.id)
    ).all()
    db.rollback()  # suelta la lectura; cada cita va en su propia transacción

    resultado = {"enviados": 0, "sin_correo": 0, "fallidos": 0}
    for cita_id in ids:
        cita = db.scalar(select(Cita).where(Cita.id == cita_id, Cita.recordatorio_enviado.is_(False))
                         .with_for_update(skip_locked=True))
        if cita is None:  # otro proceso ya lo está enviando o ya se envió
            db.rollback()
            continue
        try:
            enviar_recordatorio(db, cita, usuario)
            db.commit()
            resultado["enviados"] += 1
        except SinCorreo:
            db.rollback()
            resultado["sin_correo"] += 1
        except correo.ErrorDeEnvio as e:
            db.rollback()
            resultado["fallidos"] += 1
            log.warning("No se pudo enviar el recordatorio de la cita %s: %s", cita_id, e)
    return resultado


def _una_vuelta() -> dict[str, int]:
    with SessionLocal() as db:
        return enviar_pendientes(db)


async def ciclo_automatico() -> None:
    """Corre mientras el backend esté arriba (lo arranca main.py)."""
    minutos = max(1, int(os.getenv("RECORDATORIOS_CADA_MINUTOS", "15")))
    while True:
        try:
            r = await asyncio.to_thread(_una_vuelta)
            if r["enviados"] or r["fallidos"]:
                log.info("Recordatorios por Gmail: %s enviados, %s fallidos, %s sin correo",
                         r["enviados"], r["fallidos"], r["sin_correo"])
        except Exception:  # un error de red o de base no debe tumbar el ciclo
            log.exception("Falló la revisión automática de recordatorios")
        await asyncio.sleep(minutos * 60)
