"""Historia clínica con los campos del formato en papel (Hoja 1 y Hoja 2)

Solo cambia el contenido de las columnas JSONB (la tabla no cambia):
- heredofamiliares: renglones del papel y casillas por familiar (`familiares`).
- patologicos: las enfermedades del papel; "enfermedades crónicas" pasa al texto libre.
- exploracion_sistemas: circulatorio, nervioso, respiratorio, digestivo y óseo.

Revision ID: 0008
Revises: 0007
"""
import json
import re

import sqlalchemy as sa
from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None

# Enfermedad anterior -> renglón del papel
HEREDO = {"Hipertensión": "Hipertensión arterial", "Cáncer": "Neoplasias"}
# Sistema anterior -> columna del papel (cabeza y cuello no tiene columna: pasa al texto de exploración)
SISTEMAS = {"torax": "respiratorio", "abdomen": "digestivo", "extremidades": "oseo", "neurologico": "nervioso"}


def _familiares(texto: str | None) -> list[str]:
    """Casillas que se pueden deducir sin adivinar del texto libre ("Madre, tipo 2")."""
    t = (texto or "").lower()
    res = []
    if re.search(r"\bmadre|\bmam[aá]", t):
        res.append("madre")
    if re.search(r"\bpadre|\bpap[aá]", t):
        res.append("padre")
    if re.search(r"\bherman", t):
        res.append("hermanos")
    return res


def _agregar(texto: str | None, linea: str) -> str:
    return f"{texto.rstrip()}\n{linea}" if texto and texto.strip() else linea


def upgrade() -> None:
    con = op.get_bind()
    filas = con.execute(sa.text(
        "SELECT id, heredofamiliares, patologicos, exploracion_sistemas, antecedentes_patologicos, exploracion_fisica "
        "FROM historias_clinicas"
    )).mappings().all()
    for f in filas:
        heredo, pat, sis = f["heredofamiliares"], f["patologicos"], f["exploracion_sistemas"]
        libre_pat, expl = f["antecedentes_patologicos"], f["exploracion_fisica"]

        if heredo:
            nuevos = []
            for h in heredo:
                h = dict(h)
                if h["enfermedad"] == "Enfermedades de la piel":
                    # No hay renglón en el papel: va a "Otra" con el nombre en el detalle.
                    if not h.get("presente"):
                        continue
                    h["enfermedad"] = "Otra"
                    h["parentesco"] = _agregar(None, f"Enfermedades de la piel{': ' + h['parentesco'] if h.get('parentesco') else ''}")
                h["enfermedad"] = HEREDO.get(h["enfermedad"], h["enfermedad"])
                h["familiares"] = _familiares(h.get("parentesco")) if h.get("presente") else []
                nuevos.append(h)
            heredo = nuevos

        if pat and "enfermedades_cronicas" in pat:
            pat = dict(pat)
            cronicas = pat.pop("enfermedades_cronicas") or {}
            if cronicas.get("presente") is not None or cronicas.get("detalle"):
                si_no = {True: "Sí", False: "No"}.get(cronicas.get("presente"), "")
                detalle = cronicas.get("detalle") or ""
                libre_pat = _agregar(libre_pat, f"Enfermedades crónicas: {si_no}{', ' if si_no and detalle else ''}{detalle}")

        if sis:
            nuevo = {}
            for clave, valor in sis.items():
                if clave == "cabeza_cuello":
                    if valor:
                        expl = _agregar(expl, f"Cabeza y cuello: {valor}")
                else:
                    nuevo[SISTEMAS.get(clave, clave)] = valor
            sis = nuevo

        con.execute(
            sa.text(
                "UPDATE historias_clinicas SET heredofamiliares = CAST(:h AS jsonb), patologicos = CAST(:p AS jsonb), "
                "exploracion_sistemas = CAST(:s AS jsonb), antecedentes_patologicos = :lp, exploracion_fisica = :ef WHERE id = :id"
            ),
            {
                "h": None if heredo is None else json.dumps(heredo, ensure_ascii=False),
                "p": None if pat is None else json.dumps(pat, ensure_ascii=False),
                "s": None if sis is None else json.dumps(sis, ensure_ascii=False),
                "lp": libre_pat,
                "ef": expl,
                "id": f["id"],
            },
        )


def downgrade() -> None:
    # Vuelta aproximada: renombra lo que tenía equivalente. Lo que solo existe en el papel se conserva
    # en el JSON (el esquema anterior lo ignora) y el texto movido a los campos libres se queda ahí.
    con = op.get_bind()
    filas = con.execute(sa.text("SELECT id, heredofamiliares, exploracion_sistemas FROM historias_clinicas")).mappings().all()
    inverso_heredo = {v: k for k, v in HEREDO.items()}
    inverso_sis = {v: k for k, v in SISTEMAS.items()}
    for f in filas:
        heredo = [{**h, "enfermedad": inverso_heredo.get(h["enfermedad"], h["enfermedad"])} for h in f["heredofamiliares"] or []]
        sis = {inverso_sis.get(k, k): v for k, v in (f["exploracion_sistemas"] or {}).items()}
        con.execute(
            sa.text("UPDATE historias_clinicas SET heredofamiliares = CAST(:h AS jsonb), exploracion_sistemas = CAST(:s AS jsonb) WHERE id = :id"),
            {
                "h": json.dumps(heredo, ensure_ascii=False) if f["heredofamiliares"] is not None else None,
                "s": json.dumps(sis, ensure_ascii=False) if f["exploracion_sistemas"] is not None else None,
                "id": f["id"],
            },
        )
