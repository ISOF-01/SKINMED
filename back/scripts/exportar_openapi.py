"""Escribe el contrato de la API (OpenAPI) en back/docs/api/openapi.json.

Es la única fuente de verdad de los datos que viajan entre el backend y el frontend.
El frontend genera sus tipos de este archivo (`npm run esquema` en front/), así que
cada vez que cambies un schema o un endpoint corre, desde back/:

    python -m scripts.exportar_openapi

y sube el archivo junto con tu cambio. Las pruebas fallan si está desactualizado.
"""
import json
from pathlib import Path

from app.main import app

DESTINO = Path(__file__).resolve().parent.parent / "docs" / "api" / "openapi.json"


def contrato() -> str:
    return json.dumps(app.openapi(), ensure_ascii=False, indent=2, sort_keys=True) + "\n"


if __name__ == "__main__":
    DESTINO.write_text(contrato(), encoding="utf-8")
    print(f"Contrato escrito en {DESTINO}")
