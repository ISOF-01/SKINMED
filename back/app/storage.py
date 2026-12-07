"""Almacenamiento de archivos (firmas y fotos). La base de datos solo guarda la ruta relativa.

Si hay credenciales de Neon Object Storage (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL_S3,
AWS_REGION, que pone `neon deploy`), los archivos van al bucket STORAGE_BUCKET ("uploads"). Si no, van a
STORAGE_DIR en disco, para que nadie del equipo se quede bloqueado sin cuenta de Neon.
"""
import logging
import os
from pathlib import Path, PurePosixPath

from dotenv import load_dotenv
from fastapi import HTTPException

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

STORAGE_DIR = Path(os.getenv("STORAGE_DIR", Path(__file__).resolve().parent.parent / "storage"))
STORAGE_BUCKET = os.getenv("STORAGE_BUCKET", "uploads")

PNG = b"\x89PNG\r\n\x1a\n"
JPEG = b"\xff\xd8\xff"
TIPOS = {"png": "image/png", "jpg": "image/jpeg"}

VARIABLES_BUCKET = ("AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_ENDPOINT_URL_S3")

_cliente_s3 = None


def extension_de(contenido: bytes) -> str | None:
    """Detecta el tipo real por los primeros bytes (no confiamos en el nombre ni en el Content-Type)."""
    if contenido.startswith(PNG):
        return "png"
    if contenido.startswith(JPEG):
        return "jpg"
    return None


def tipo_de(ruta_relativa: str) -> str:
    return TIPOS.get(PurePosixPath(ruta_relativa).suffix.lstrip("."), "application/octet-stream")


def usa_bucket() -> bool:
    return bool(STORAGE_BUCKET) and all(os.getenv(v) for v in VARIABLES_BUCKET)


def avisar_configuracion() -> None:
    """Se llama al arrancar: deja en el log si los archivos van a disco y por qué."""
    if usa_bucket():
        return
    log = logging.getLogger("uvicorn.error")
    faltan = [v for v in VARIABLES_BUCKET if not os.getenv(v)]
    if len(faltan) < len(VARIABLES_BUCKET):
        log.warning("Bucket a medio configurar, faltan %s: firmas y fotos se guardan en disco (%s).",
                    ", ".join(faltan), STORAGE_DIR)
    else:
        log.warning("Sin credenciales del bucket: firmas y fotos se guardan en disco (%s). "
                    "Si el servidor borra su disco al reiniciar, se pierden.", STORAGE_DIR)


def _s3():
    """Cliente S3 hacia Neon. Neon solo acepta direcciones path-style y firma SigV4."""
    global _cliente_s3
    if _cliente_s3 is None:
        import boto3
        from botocore.config import Config

        _cliente_s3 = boto3.client(
            "s3",
            endpoint_url=os.environ["AWS_ENDPOINT_URL_S3"],
            region_name=os.getenv("AWS_REGION"),
            config=Config(s3={"addressing_style": "path"}, signature_version="s3v4"),
        )
    return _cliente_s3


def _llave(ruta_relativa: str) -> str:
    """Valida la ruta antes de usarla como llave del bucket (sin rutas absolutas ni '..')."""
    partes = PurePosixPath(ruta_relativa).parts
    if not partes or ruta_relativa.startswith("/") or "\\" in ruta_relativa or ".." in partes:
        raise HTTPException(400, "Ruta de archivo inválida")
    return ruta_relativa


def ruta_absoluta(ruta_relativa: str) -> Path:
    base = STORAGE_DIR.resolve()
    destino = (base / ruta_relativa).resolve()
    if base not in destino.parents:
        raise HTTPException(400, "Ruta de archivo inválida")
    return destino


def guardar(ruta_relativa: str, contenido: bytes) -> None:
    if usa_bucket():
        _s3().put_object(Bucket=STORAGE_BUCKET, Key=_llave(ruta_relativa), Body=contenido,
                         ContentType=tipo_de(ruta_relativa))
        return
    destino = ruta_absoluta(ruta_relativa)
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_bytes(contenido)


def borrar(ruta_relativa: str) -> None:
    """Borra el archivo si existe. Solo limpia lo que una operación fallida dejó suelto: nunca lanza error,
    para no tapar el error original; si no se puede borrar, queda en el log."""
    try:
        if usa_bucket():
            _s3().delete_object(Bucket=STORAGE_BUCKET, Key=_llave(ruta_relativa))
        else:
            ruta_absoluta(ruta_relativa).unlink(missing_ok=True)
    except Exception:
        logging.getLogger("uvicorn.error").exception("No se pudo borrar el archivo suelto %s", ruta_relativa)


def leer(ruta_relativa: str) -> bytes | None:
    """Contenido del archivo, o None si no existe."""
    if usa_bucket():
        from botocore.exceptions import ClientError

        try:
            respuesta = _s3().get_object(Bucket=STORAGE_BUCKET, Key=_llave(ruta_relativa))
        except ClientError as e:
            if e.response.get("Error", {}).get("Code") in ("NoSuchKey", "404", "NotFound"):
                return None
            raise
        return respuesta["Body"].read()
    archivo = ruta_absoluta(ruta_relativa)
    return archivo.read_bytes() if archivo.is_file() else None
