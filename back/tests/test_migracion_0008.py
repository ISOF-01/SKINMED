"""La migración 0008 convierte la historia clínica guardada al formato del papel."""
import importlib.util
import json
from pathlib import Path

import sqlalchemy as sa

from tests.bd import engine_de_pruebas

RUTA = Path(__file__).resolve().parents[1] / "migrations" / "versions" / "0008_historia_formato_papel.py"


def _migracion():
    spec = importlib.util.spec_from_file_location("m0008", RUTA)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


ESQUEMA = "skinmed_migracion_test"


def test_convierte_formato_anterior(monkeypatch):
    m = _migracion()
    engine = engine_de_pruebas(ESQUEMA)
    with engine.begin() as con:
        con.execute(sa.text(f"DROP SCHEMA IF EXISTS {ESQUEMA} CASCADE; CREATE SCHEMA {ESQUEMA}"))
    with engine.begin() as con:
        # Solo las columnas que toca la migración.
        con.execute(sa.text(
            "CREATE TABLE historias_clinicas (id int PRIMARY KEY, heredofamiliares jsonb, patologicos jsonb, "
            "exploracion_sistemas jsonb, antecedentes_patologicos text, exploracion_fisica text)"))
        hid = 1
        con.execute(sa.text(
            "INSERT INTO historias_clinicas VALUES (:id, CAST(:h AS jsonb), CAST(:p AS jsonb), CAST(:s AS jsonb), NULL, 'Frente con líneas')"),
            {"id": hid,
             "h": json.dumps([{"enfermedad": "Diabetes", "presente": True, "parentesco": "Madre y hermano, tipo 2"},
                              {"enfermedad": "Hipertensión", "presente": False},
                              {"enfermedad": "Enfermedades de la piel", "presente": True, "parentesco": "Psoriasis"}]),
             "p": json.dumps({"enfermedades_cronicas": {"presente": True, "detalle": "Hipotiroidismo"}, "cirugias": {"presente": False}}),
             "s": json.dumps({"cabeza_cuello": "Sin adenopatías", "torax": "Normal", "neurologico": None})})
        monkeypatch.setattr(m.op, "get_bind", lambda: con)
        m.upgrade()
        f = con.execute(sa.text("SELECT * FROM historias_clinicas WHERE id = :id"), {"id": hid}).mappings().one()
    with engine.begin() as con:
        con.execute(sa.text(f"DROP SCHEMA {ESQUEMA} CASCADE"))
    assert f["heredofamiliares"] == [
        {"enfermedad": "Diabetes", "presente": True, "parentesco": "Madre y hermano, tipo 2", "familiares": ["madre", "hermanos"]},
        {"enfermedad": "Hipertensión arterial", "presente": False, "familiares": []},
        {"enfermedad": "Otra", "presente": True, "parentesco": "Enfermedades de la piel: Psoriasis", "familiares": []},
    ]
    assert f["patologicos"] == {"cirugias": {"presente": False}}
    assert f["antecedentes_patologicos"] == "Enfermedades crónicas: Sí, Hipotiroidismo"
    assert f["exploracion_sistemas"] == {"respiratorio": "Normal", "nervioso": None}
    assert f["exploracion_fisica"] == "Frente con líneas\nCabeza y cuello: Sin adenopatías"
