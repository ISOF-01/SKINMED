import asyncio
import logging
import os
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError

from app import correo, recordatorios, storage
from app.routers import archivos, auth, captura, citas, clinico, pacientes, usuarios

storage.avisar_configuracion()
log = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def ciclo_de_vida(_: FastAPI):
    """Al arrancar, inicia el envío automático de recordatorios por Gmail (si está configurado)."""
    tarea = None
    if recordatorios.automatico_activo():
        tarea = asyncio.create_task(recordatorios.ciclo_automatico())
        log.info("Recordatorios por Gmail activos: %s h antes de cada cita", recordatorios.horas_antes())
    elif not correo.configurado():
        log.info("Recordatorios por Gmail apagados: define GMAIL_USUARIO y GMAIL_CONTRASENA_APP para activarlos.")
    yield
    if tarea:
        tarea.cancel()
        with suppress(asyncio.CancelledError):
            await tarea


app = FastAPI(
    title="SKINMED API",
    description="Expedientes clínicos y evidencia fotográfica (NOM-004). Documentación interactiva en /docs.",
    version="1.0.0",
    lifespan=ciclo_de_vida,
)

# CORS_ORIGINS="http://localhost:5173,https://mi-front.com"  (por defecto cualquier origen, solo para desarrollo)
cors_raw = os.getenv("CORS_ORIGINS") or os.getenv("CORS_ORIGIN", "*")
origenes = [o.strip() for o in cors_raw.split(",") if o.strip()]
# expose_headers: el frontend lee el token nuevo que manda el backend cuando el usuario cambia su contraseña.
# Comprime las respuestas grandes (listas de pacientes, bitácora): varias veces menos datos por la red.
app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(CORSMiddleware, allow_origins=origenes, allow_methods=["*"], allow_headers=["*"],
                   expose_headers=["X-Nuevo-Token"])

# Todas las rutas cuelgan de /api (convención de los contratos del repo). API_PREFIX="" para quitarlo.
PREFIJO = os.getenv("API_PREFIX", "/api")
for modulo in (auth, usuarios, pacientes, clinico, archivos, citas, captura):
    app.include_router(modulo.router, prefix=PREFIJO)
app.include_router(usuarios.admin, prefix=PREFIJO)


@app.exception_handler(IntegrityError)
async def conflicto_bd(_: Request, __: IntegrityError):
    return JSONResponse(status_code=409, content={"detail": "El dato choca con una regla de la base de datos"})


@app.get(f"{PREFIJO}/salud", tags=["Sistema"], summary="Para comprobar que el servidor está arriba")
def salud():
    return {"estado": "ok"}
