"""El contrato que usa el frontend (docs/api/openapi.json) debe ser el del código actual (no necesita base de datos)."""
from scripts.exportar_openapi import DESTINO, contrato


def test_openapi_json_esta_al_dia():
    assert DESTINO.read_text(encoding="utf-8") == contrato(), (
        "docs/api/openapi.json está desactualizado: corre `python -m scripts.exportar_openapi` desde back/ "
        "y luego `npm run esquema` desde front/"
    )
