"""Crea la cuenta de administrador, o da el rol de administrador a una cuenta que ya existe.

    uv run python -m scripts.crear_admin --correo admin@ejemplo.com --nombre "Nombre"

Pide la contraseña sin mostrarla (solo para una cuenta nueva). Usa DATABASE_URL (back/.env).
"""
import argparse
import getpass

from sqlalchemy import func, select

from app.database import SessionLocal
from app.models import Usuario
from app.security import hash_password


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--correo", required=True)
    p.add_argument("--nombre", default="Administrador SKINMED", help="Solo para una cuenta nueva")
    args = p.parse_args()
    correo = args.correo.strip().lower()
    with SessionLocal() as db:
        usuario = db.scalar(select(Usuario).where(func.lower(Usuario.correo) == correo))
        if usuario:
            usuario.rol, usuario.activo = "admin", True
            print(f"{usuario.nombre} ({correo}) ahora es administrador.")
        else:
            clave = getpass.getpass("Contraseña (mínimo 8 caracteres): ")
            if len(clave) < 8 or clave != getpass.getpass("Repítela: "):
                raise SystemExit("La contraseña es muy corta o no coincide; no se creó nada.")
            db.add(Usuario(nombre=args.nombre, correo=correo, password_hash=hash_password(clave),
                           especialidad="Administración", rol="admin"))
            print(f"Cuenta de administrador creada: {correo}")
        db.commit()


if __name__ == "__main__":
    main()
