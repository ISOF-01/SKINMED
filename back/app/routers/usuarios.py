from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import intentos
from app.database import get_db
from app.models import Usuario
from app.schemas import UsuarioAdminUpdate, UsuarioNuevo, UsuarioOut, UsuarioUpdate
from app.security import (CABECERA_TOKEN_NUEVO, cerrar_otras_sesiones, crear_token, hash_password, requiere_admin,
                          usuario_actual, verify_password)
from app.utils import aplicar_cambios, registrar

router = APIRouter(prefix="/usuarios", tags=["Usuarios"])
admin = APIRouter(prefix="/admin/usuarios", tags=["Administración"])


def _correo_libre(db: Session, correo: str, propio_id: int | None = None) -> str:
    correo = correo.lower()
    otro = db.scalar(select(Usuario.id).where(func.lower(Usuario.correo) == correo))
    if otro is not None and otro != propio_id:
        raise HTTPException(409, "Ya existe una cuenta con ese correo")
    return correo


def _usuario(db: Session, usuario_id: int) -> Usuario:
    usuario = db.get(Usuario, usuario_id)
    if usuario is None:
        raise HTTPException(404, "Usuario no encontrado")
    return usuario


@router.get("/{usuario_id}", response_model=UsuarioOut, summary="Consulta los datos de un médico")
def ver_usuario(usuario_id: int, db: Session = Depends(get_db), _: Usuario = Depends(usuario_actual)):
    return _usuario(db, usuario_id)


@router.patch("/{usuario_id}", response_model=UsuarioOut,
              summary="Edita tu propia cuenta. Cambiar el correo o la contraseña pide la actual (403 si no coincide)")
def editar_usuario(usuario_id: int, datos: UsuarioUpdate, response: Response, db: Session = Depends(get_db),
                   actual: Usuario = Depends(usuario_actual)):
    if usuario_id != actual.id:
        raise HTTPException(403, "Solo puedes editar tu propio perfil")
    cambios = datos.model_dump(exclude_unset=True)
    nueva = cambios.pop("contraseña", None)
    contraseña_actual = cambios.pop("contraseña_actual", None)
    if nueva or "correo" in cambios:
        llave = f"contrasena:{actual.id}"
        intentos.revisar(llave)
        if not verify_password(contraseña_actual, actual.password_hash):
            intentos.fallo(llave)
            raise HTTPException(403, "La contraseña actual no es correcta")
        intentos.acierto(llave)
    if cambios.get("correo"):
        cambios["correo"] = _correo_libre(db, cambios["correo"], actual.id)
    campos = aplicar_cambios(actual, cambios, no_nulos=("nombre", "correo", "especialidad"))
    if nueva:
        actual.password_hash = hash_password(nueva)
        cerrar_otras_sesiones(actual)  # las sesiones abiertas en otros dispositivos se cierran
        campos.append("contraseña")  # la bitácora anota que cambió, nunca el valor
    if campos:
        registrar(db, actual, "modificacion", "usuarios", actual.id, detalle={"campos": campos})
    db.commit()
    if nueva:  # este dispositivo sigue con sesión: el frontend toma el token nuevo de la cabecera
        response.headers[CABECERA_TOKEN_NUEVO] = crear_token(actual)
    return actual


# ---------- Administración de cuentas (solo rol 'admin') ----------
@admin.get("", response_model=list[UsuarioOut], summary="Todas las cuentas del sistema")
def listar_usuarios(db: Session = Depends(get_db), _: Usuario = Depends(requiere_admin)):
    return db.scalars(select(Usuario).order_by(Usuario.activo.desc(), Usuario.nombre)).all()


@admin.post("", response_model=UsuarioOut, status_code=201, summary="Crea una cuenta (médico o administrador)")
def crear_usuario(datos: UsuarioNuevo, db: Session = Depends(get_db), actual: Usuario = Depends(requiere_admin)):
    usuario = Usuario(nombre=datos.nombre, correo=_correo_libre(db, datos.correo), password_hash=hash_password(datos.contraseña),
                      cedula_profesional=datos.cedula_profesional, especialidad=datos.especialidad, rol=datos.rol)
    db.add(usuario)
    db.flush()
    db.refresh(usuario)
    registrar(db, actual, "alta", "usuarios", usuario.id, detalle={"rol": datos.rol})
    db.commit()
    return usuario


@admin.patch("/{usuario_id}", response_model=UsuarioOut,
             summary="Edita cualquier cuenta: datos, rol, activa/desactiva o pone una contraseña temporal")
def administrar_usuario(usuario_id: int, datos: UsuarioAdminUpdate, response: Response, db: Session = Depends(get_db),
                        actual: Usuario = Depends(requiere_admin)):
    usuario = _usuario(db, usuario_id)
    cambios = datos.model_dump(exclude_unset=True)
    nueva = cambios.pop("contraseña", None)
    # Que nunca se quede el sistema sin administrador por un clic propio.
    if usuario.id == actual.id and (cambios.get("rol", "admin") != "admin" or cambios.get("activo", True) is False):
        raise HTTPException(409, "No puedes quitarte el rol de administrador ni desactivar tu propia cuenta")
    if cambios.get("correo"):
        cambios["correo"] = _correo_libre(db, cambios["correo"], usuario.id)
    campos = aplicar_cambios(usuario, cambios, no_nulos=("nombre", "correo", "especialidad", "rol", "activo"))
    if nueva:
        usuario.password_hash = hash_password(nueva)
        campos.append("contraseña")
    # Contraseña temporal nueva o cuenta desactivada: se cierran las sesiones abiertas de esa persona.
    cerrar = bool(nueva) or cambios.get("activo") is False
    if cerrar:
        cerrar_otras_sesiones(usuario)
    if campos:
        registrar(db, actual, "modificacion", "usuarios", usuario.id, detalle={"campos": campos})
    db.commit()
    if cerrar and usuario.id == actual.id:  # el administrador se cambió su propia contraseña: sigue con sesión
        response.headers[CABECERA_TOKEN_NUEVO] = crear_token(actual)
    return usuario
