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


def hash_password(password: str) -> str:
    return bcrypt.hashpw(_bytes(password), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(_bytes(password), password_hash.encode())
    except ValueError:  # hash inválido, p. ej. el 'PENDIENTE_HASH' del seed
        return False


def crear_token(usuario_id: int) -> str:
    exp = datetime.now(timezone.utc) + timedelta(hours=TOKEN_HORAS)
    return jwt.encode({"sub": str(usuario_id), "exp": exp}, SECRET_KEY, algorithm=ALGORITHM)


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
    if usuario is None or not usuario.activo:
        raise error
    return usuario


def requiere_admin(usuario: Usuario = Depends(usuario_actual)) -> Usuario:
    """Solo el administrador (rol 'admin') administra las cuentas del sistema."""
    if usuario.rol != "admin":
        raise HTTPException(403, "Solo el administrador puede hacer esto")
    return usuario
