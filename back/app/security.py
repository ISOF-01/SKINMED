"""Contraseñas (bcrypt) y sesión (JWT). Cada petición protegida manda `Authorization: Bearer <token>`."""
import logging
import os
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Usuario

SECRET_KEY = os.getenv("SECRET_KEY") or os.getenv(
    "JWT_SECRET", "cambia-esto-en-produccion-clave-de-desarrollo"
)
ALGORITHM = "HS256"
TOKEN_HORAS = int(os.getenv("TOKEN_HORAS", "8"))

if SECRET_KEY == "cambia-esto-en-produccion-clave-de-desarrollo":
    logging.getLogger("uvicorn.error").warning("SECRET_KEY por defecto: defínela en el entorno antes de desplegar.")

bearer = HTTPBearer(auto_error=False)


def _bytes(password: str) -> bytes:
    return password.encode("utf-8")[:72]  # bcrypt solo usa los primeros 72 bytes


# Costo de bcrypt. 10 es el mínimo que recomienda OWASP y tarda ~4 veces menos que 12: en el servidor gratuito de
# Render (CPU compartida) el 12 tardaba ~2 s en cada inicio de sesión. Las contraseñas guardadas con otro costo se
# vuelven a cifrar con este la próxima vez que el usuario entra (ver necesita_recifrar).
BCRYPT_COSTO = int(os.getenv("BCRYPT_COSTO", "10"))


def hash_password(password: str) -> str:
    return bcrypt.hashpw(_bytes(password), bcrypt.gensalt(rounds=BCRYPT_COSTO)).decode()


def necesita_recifrar(password_hash: str) -> bool:
    """True si el hash se guardó con un costo distinto al actual ("$2b$12$..." → 12)."""
    partes = password_hash.split("$")
    return len(partes) > 3 and partes[2].isdigit() and int(partes[2]) != BCRYPT_COSTO


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(_bytes(password), password_hash.encode())
    except ValueError:  # hash inválido, p. ej. el 'PENDIENTE_HASH' del seed
        return False


# Cabecera con un token nuevo cuando el propio usuario cambia su contraseña (el anterior deja de valer).
CABECERA_TOKEN_NUEVO = "X-Nuevo-Token"


def crear_token(usuario: Usuario) -> str:
    exp = datetime.now(timezone.utc) + timedelta(hours=TOKEN_HORAS)
    datos = {"sub": str(usuario.id), "v": usuario.version_sesion or 0, "exp": exp}
    return jwt.encode(datos, SECRET_KEY, algorithm=ALGORITHM)


def cerrar_otras_sesiones(usuario: Usuario) -> None:
    """Los tokens emitidos antes dejan de valer (cambio de contraseña, cuenta desactivada)."""
    usuario.version_sesion = (usuario.version_sesion or 0) + 1


def usuario_actual(
    credenciales: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> Usuario:
    error = HTTPException(401, "Sesión inválida o vencida", headers={"WWW-Authenticate": "Bearer"})
    if credenciales is None:
        raise error
    try:
        datos = jwt.decode(credenciales.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        usuario = db.get(Usuario, int(datos["sub"]))
    except (jwt.PyJWTError, KeyError, ValueError):
        raise error
    if usuario is None or not usuario.activo or datos.get("v", 0) != (usuario.version_sesion or 0):
        raise error
    return usuario


def medico_actual(usuario: Usuario = Depends(usuario_actual)) -> Usuario:
    """El expediente clínico (pacientes, historia, notas, consentimientos, fotos, citas, modo captura) solo es para
    cuentas con cédula profesional: la NOM-004 pide el nombre y la cédula del médico en cada registro. Un administrador
    con cédula también trabaja como médico; uno sin cédula solo administra cuentas y consulta la bitácora."""
    if not (usuario.cedula_profesional or "").strip():
        raise HTTPException(403, "Tu cuenta no tiene cédula profesional, así que no puede ver ni registrar expedientes. "
                                 "Pídele al administrador que la agregue.")
    return usuario


def requiere_admin(usuario: Usuario = Depends(usuario_actual)) -> Usuario:
    """Solo el administrador (rol 'admin') administra las cuentas del sistema."""
    if usuario.rol != "admin":
        raise HTTPException(403, "Solo el administrador puede hacer esto")
    return usuario
