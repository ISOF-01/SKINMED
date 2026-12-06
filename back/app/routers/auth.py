from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Usuario
from app.schemas import LoginIn, TokenOut, UsuarioOut, VerificarIn
from app.security import crear_token, hash_password, usuario_actual, verify_password

router = APIRouter(prefix="/auth", tags=["Autenticación"])

# Las cuentas las crea el administrador (POST /admin/usuarios): no hay registro público.
_HASH_FALSO = hash_password("relleno")  # para que el tiempo de respuesta no revele si el correo existe


@router.post("/login", response_model=TokenOut, summary="Inicia sesión y devuelve un token")
def login(datos: LoginIn, db: Session = Depends(get_db)):
    usuario = db.scalar(select(Usuario).where(func.lower(Usuario.correo) == datos.correo.lower()))
    ok = verify_password(datos.contraseña, usuario.password_hash if usuario else _HASH_FALSO)
    if usuario is None or not ok or not usuario.activo:
        raise HTTPException(401, "Correo o contraseña incorrectos")
    return TokenOut(access_token=crear_token(usuario.id), usuario=UsuarioOut.model_validate(usuario))


@router.get("/me", response_model=UsuarioOut, summary="Datos del médico con sesión iniciada")
def yo(usuario: Usuario = Depends(usuario_actual)):
    return usuario


@router.post("/verificar-contrasena", summary="Confirma la contraseña del médico con sesión (salir del modo captura)")
def verificar_contrasena(datos: VerificarIn, usuario: Usuario = Depends(usuario_actual)):
    if not verify_password(datos.contraseña, usuario.password_hash):
        raise HTTPException(403, "Contraseña incorrecta")
    return {"valida": True}
