from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import intentos
from app.database import get_db
from app.models import Usuario
from app.schemas import LoginIn, TokenOut, UsuarioOut, VerificarIn
from app.security import crear_token, hash_password, necesita_recifrar, usuario_actual, verify_password

router = APIRouter(prefix="/auth", tags=["Autenticación"])

# Las cuentas las crea el administrador (POST /admin/usuarios): no hay registro público.
_HASH_FALSO = hash_password("relleno")  # para que el tiempo de respuesta no revele si el correo existe


@router.post("/login", response_model=TokenOut, summary="Inicia sesión y devuelve un token")
def login(datos: LoginIn, request: Request, db: Session = Depends(get_db)):
    # 5 fallos seguidos con el mismo correo desde el mismo equipo bloquean 15 min (429): frena a quien adivina contraseñas.
    llave = f"login:{datos.correo.lower()}:{request.client.host if request.client else ''}"
    intentos.revisar(llave)
    usuario = db.scalar(select(Usuario).where(func.lower(Usuario.correo) == datos.correo.lower()))
    ok = verify_password(datos.contraseña, usuario.password_hash if usuario else _HASH_FALSO)
    if usuario is None or not ok or not usuario.activo:
        intentos.fallo(llave)
        raise HTTPException(401, "Correo o contraseña incorrectos")
    intentos.acierto(llave)
    if necesita_recifrar(usuario.password_hash):  # la contraseña es correcta: se guarda con el costo actual
        usuario.password_hash = hash_password(datos.contraseña)
        db.commit()
    return TokenOut(access_token=crear_token(usuario), usuario=UsuarioOut.model_validate(usuario))


@router.get("/me", response_model=UsuarioOut, summary="Datos del médico con sesión iniciada")
def yo(usuario: Usuario = Depends(usuario_actual)):
    return usuario


@router.post("/verificar-contrasena", summary="Confirma la contraseña del médico con sesión (salir del modo captura)")
def verificar_contrasena(datos: VerificarIn, usuario: Usuario = Depends(usuario_actual)):
    # El paciente tiene la tablet: no puede probar contraseñas del médico sin límite.
    llave = f"contrasena:{usuario.id}"
    intentos.revisar(llave)
    if not verify_password(datos.contraseña, usuario.password_hash):
        intentos.fallo(llave)
        raise HTTPException(403, "Contraseña incorrecta")
    intentos.acierto(llave)
    return {"valida": True}
