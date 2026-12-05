from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Usuario
from app.schemas import UsuarioOut, UsuarioUpdate
from app.security import hash_password, usuario_actual, verify_password
from app.utils import aplicar_cambios, registrar

router = APIRouter(prefix="/usuarios", tags=["Usuarios"])


@router.get("/{usuario_id}", response_model=UsuarioOut, summary="Consulta los datos de un médico")
def ver_usuario(usuario_id: int, db: Session = Depends(get_db), _: Usuario = Depends(usuario_actual)):
    usuario = db.get(Usuario, usuario_id)
    if usuario is None:
        raise HTTPException(404, "Usuario no encontrado")
    return usuario


@router.patch("/{usuario_id}", response_model=UsuarioOut,
              summary="Edita tu propio perfil. Para cambiar la contraseña pide la actual (403 si no coincide)")
def editar_usuario(usuario_id: int, datos: UsuarioUpdate, db: Session = Depends(get_db),
                   actual: Usuario = Depends(usuario_actual)):
    if usuario_id != actual.id:
        raise HTTPException(403, "Solo puedes editar tu propio perfil")
    cambios = datos.model_dump(exclude_unset=True)
    nueva = cambios.pop("contraseña", None)
    contraseña_actual = cambios.pop("contraseña_actual", None)
    if nueva and not verify_password(contraseña_actual, actual.password_hash):
        raise HTTPException(403, "La contraseña actual no es correcta")
    campos = aplicar_cambios(actual, cambios, ("nombre", "especialidad"))
    if nueva:
        actual.password_hash = hash_password(nueva)
        campos.append("contraseña")  # la bitácora anota que cambió, nunca el valor
    if campos:
        registrar(db, actual, "modificacion", "usuarios", actual.id, detalle={"campos": campos})
    db.commit()
    return actual
