"""Fotos y firmas de ejemplo del seed (no necesita base de datos)."""
import io

import pytest
from PIL import Image

from app import storage
from scripts import cargar_archivos_ejemplo as ejemplo


@pytest.fixture()
def disco(tmp_path, monkeypatch):
    monkeypatch.setattr(storage, "STORAGE_DIR", tmp_path)
    monkeypatch.setattr(storage, "STORAGE_BUCKET", "")


def test_cubre_todos_los_archivos_del_seed():
    rutas = ejemplo.rutas_del_seed()
    assert len([r for r in rutas if r.startswith("fotos/")]) == 7
    assert len([r for r in rutas if r.startswith("firmas/")]) == 5


def test_crea_imagenes_validas_y_no_repite(disco):
    rutas = ejemplo.cargar()
    assert rutas == ejemplo.rutas_del_seed()
    for ruta in rutas:
        contenido = storage.leer(ruta)
        assert storage.extension_de(contenido) == ("jpg" if ruta.endswith(".jpg") else "png")
        Image.open(io.BytesIO(contenido)).verify()
    assert ejemplo.cargar() == []  # ya existen
    assert len(ejemplo.cargar(sobrescribir=True)) == len(rutas)


def test_no_escribe_en_el_bucket(monkeypatch):
    monkeypatch.setattr(storage, "usa_bucket", lambda: True)
    with pytest.raises(RuntimeError):
        ejemplo.cargar()
