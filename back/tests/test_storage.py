"""Almacenamiento en el bucket de Neon, con un cliente S3 falso (no necesita red ni base de datos)."""
import io

import pytest
from botocore.exceptions import ClientError
from fastapi import HTTPException

from app import storage


class S3Falso:
    def __init__(self):
        self.objetos = {}

    def put_object(self, Bucket, Key, Body, ContentType):
        self.objetos[(Bucket, Key)] = (Body, ContentType)

    def delete_object(self, Bucket, Key):
        self.objetos.pop((Bucket, Key), None)

    def get_object(self, Bucket, Key):
        if (Bucket, Key) not in self.objetos:
            raise ClientError({"Error": {"Code": "NoSuchKey"}}, "GetObject")
        return {"Body": io.BytesIO(self.objetos[(Bucket, Key)][0])}


@pytest.fixture()
def s3(monkeypatch):
    falso = S3Falso()
    monkeypatch.setattr(storage, "STORAGE_BUCKET", "uploads")
    monkeypatch.setenv("AWS_ENDPOINT_URL_S3", "https://s3.ejemplo.invalid")
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "llave-de-prueba")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "secreto-de-prueba")
    monkeypatch.setattr(storage, "_s3", lambda: falso)
    return falso


def test_guarda_y_lee_del_bucket(s3, tmp_path, monkeypatch):
    monkeypatch.setattr(storage, "STORAGE_DIR", tmp_path)
    assert storage.usa_bucket()
    storage.guardar("fotos/1/2/frente.jpg", b"\xff\xd8\xffdatos")
    assert s3.objetos[("uploads", "fotos/1/2/frente.jpg")] == (b"\xff\xd8\xffdatos", "image/jpeg")
    assert storage.leer("fotos/1/2/frente.jpg") == b"\xff\xd8\xffdatos"
    assert storage.leer("fotos/1/2/perfil_derecho.jpg") is None
    assert not any(tmp_path.iterdir())  # nada se escribió en disco


@pytest.mark.parametrize("ruta", ["../fuera.png", "/absoluta.png", "fotos/../../x.png", "fotos\\x.png", ""])
def test_rechaza_llaves_peligrosas(s3, ruta):
    with pytest.raises(HTTPException):
        storage.guardar(ruta, b"x")


def test_sin_credenciales_usa_disco(tmp_path, monkeypatch):
    monkeypatch.delenv("AWS_ENDPOINT_URL_S3", raising=False)
    monkeypatch.setattr(storage, "STORAGE_DIR", tmp_path)
    assert not storage.usa_bucket()
    storage.guardar("firmas/1/a.png", b"\x89PNG\r\n\x1a\n")
    assert (tmp_path / "firmas/1/a.png").is_file() and storage.leer("firmas/1/a.png").startswith(b"\x89PNG")


def test_sin_llave_secreta_usa_disco(s3, monkeypatch):
    monkeypatch.delenv("AWS_SECRET_ACCESS_KEY", raising=False)
    assert not storage.usa_bucket()


def test_avisa_si_el_bucket_esta_a_medias(monkeypatch, caplog):
    monkeypatch.setattr(storage, "STORAGE_BUCKET", "uploads")
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "llave-de-prueba")
    monkeypatch.delenv("AWS_SECRET_ACCESS_KEY", raising=False)
    monkeypatch.delenv("AWS_ENDPOINT_URL_S3", raising=False)
    storage.avisar_configuracion()
    assert "AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL_S3" in caplog.text


def test_borrar_en_bucket_y_en_disco(s3, tmp_path, monkeypatch):
    storage.guardar("firmas/1/a.png", b"\x89PNG\r\n\x1a\n")
    storage.borrar("firmas/1/a.png")
    assert storage.leer("firmas/1/a.png") is None
    storage.borrar("firmas/1/no-existe.png")  # no falla si ya no está

    monkeypatch.delenv("AWS_ENDPOINT_URL_S3")
    monkeypatch.setattr(storage, "STORAGE_DIR", tmp_path)
    storage.guardar("firmas/1/b.png", b"\x89PNG\r\n\x1a\n")
    storage.borrar("firmas/1/b.png")
    assert not (tmp_path / "firmas/1/b.png").exists()
    storage.borrar("firmas/1/b.png")
