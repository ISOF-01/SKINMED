"""Pruebas de la API contra PostgreSQL real (schema.sql + seed.sql en un esquema temporal por prueba).
Necesita una conexión directa (sin pooler), igual que test_schema.py: ver tests/bd.py."""
import base64
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import sessionmaker

from app import correo, intentos, storage, vigencia
from app.database import get_db
from app.main import app
from app.schemas import HistoriaIn
from app.security import hash_password
from tests.bd import engine_de_pruebas

DB_DIR = Path(__file__).resolve().parent.parent / "db"
PNG = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"0" * 32).decode()
JPG = b"\xff\xd8\xff\xe0" + b"0" * 32
SCHEMA = "skinmed_api_test"


@pytest.fixture()
def client(tmp_path, monkeypatch):
    engine = engine_de_pruebas(SCHEMA)
    with engine.begin() as conn:
        conn.execute(text(f"DROP SCHEMA IF EXISTS {SCHEMA} CASCADE; CREATE SCHEMA {SCHEMA}"))
        for nombre in ("schema.sql", "seed.sql"):
            conn.exec_driver_sql((DB_DIR / nombre).read_text(encoding="utf-8").replace("%", "%%"))
        conn.execute(text("UPDATE usuarios SET password_hash = :h"), {"h": hash_password("clave1234")})

    Sesion = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def _get_db():
        db = Sesion()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _get_db
    monkeypatch.setattr(storage, "STORAGE_DIR", tmp_path / "storage")
    monkeypatch.setattr(storage, "STORAGE_BUCKET", "")  # las pruebas nunca escriben en el bucket real
    # Nunca se manda un correo real desde las pruebas: sin Gmail y sin el envío automático.
    monkeypatch.setenv("RECORDATORIOS_AUTOMATICOS", "0")
    monkeypatch.delenv("GMAIL_USUARIO", raising=False)
    monkeypatch.delenv("GMAIL_CONTRASENA_APP", raising=False)
    monkeypatch.delenv("CRON_SECRET", raising=False)
    monkeypatch.delenv("CONSENTIMIENTO_VIGENCIA_DIAS", raising=False)
    intentos.limpiar()
    with TestClient(app, base_url="http://testserver/api") as c:  # las rutas cuelgan de /api
        yield c
    app.dependency_overrides.clear()
    with engine.begin() as conn:
        conn.execute(text(f"DROP SCHEMA {SCHEMA} CASCADE"))
    engine.dispose()


@pytest.fixture()
def auth(client):
    r = client.post("/auth/login", json={"correo": "zaulo.alcaraz@skinmed.test", "contraseña": "clave1234"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


# ---------- Autenticación y usuarios ----------
def test_login_y_me(client, auth):
    r = client.get("/auth/me", headers=auth)
    assert r.status_code == 200 and r.json()["id"] == 1
    assert "password_hash" not in r.json()


def test_verificar_contrasena(client, auth):
    assert client.post("/auth/verificar-contrasena", headers=auth, json={"contraseña": "clave1234"}).json() == {"valida": True}
    assert client.post("/auth/verificar-contrasena", headers=auth, json={"contraseña": "mala"}).status_code == 403
    assert client.post("/auth/verificar-contrasena", json={"contraseña": "clave1234"}).status_code == 401


def test_login_incorrecto_y_sin_token(client):
    r = client.post("/auth/login", json={"correo": "zaulo.alcaraz@skinmed.test", "contraseña": "mala"})
    assert r.status_code == 401
    assert client.get("/pacientes").status_code == 401
    assert client.get("/pacientes", headers={"Authorization": "Bearer basura"}).status_code == 401


def test_login_recifra_contrasenas_con_otro_costo(client, monkeypatch):
    """Una contraseña guardada con bcrypt costo 12 se vuelve a guardar con el costo actual (10) al entrar."""
    import bcrypt
    from app import security
    antiguo = bcrypt.hashpw(b"clave1234", bcrypt.gensalt(rounds=4)).decode()  # otro costo (4: rápido en pruebas)
    db = next(app.dependency_overrides[get_db]())
    db.execute(text("UPDATE usuarios SET password_hash = :h WHERE id = 1"), {"h": antiguo})
    db.commit()
    assert security.necesita_recifrar(antiguo)
    r = client.post("/auth/login", json={"correo": "zaulo.alcaraz@skinmed.test", "contraseña": "clave1234"})
    assert r.status_code == 200
    nuevo = db.execute(text("SELECT password_hash FROM usuarios WHERE id = 1")).scalar_one()
    db.close()
    assert nuevo != antiguo and not security.necesita_recifrar(nuevo)
    assert client.post("/auth/login", json={"correo": "zaulo.alcaraz@skinmed.test", "contraseña": "clave1234"}).status_code == 200


def test_sin_registro_publico(client):
    """Las cuentas solo las crea el administrador (/admin/usuarios)."""
    datos = {"nombre": "Dra. Nueva", "correo": "nueva@skinmed.test", "contraseña": "otraclave1"}
    assert client.post("/auth/registro", json=datos).status_code == 404
    assert client.post("/auth/login", json={"correo": datos["correo"], "contraseña": datos["contraseña"]}).status_code == 401


def test_usuarios(client, auth):
    assert client.get("/usuarios/2", headers=auth).json()["nombre"].startswith("Dra. Laura")
    assert client.get("/usuarios/99", headers=auth).status_code == 404
    assert client.patch("/usuarios/2", headers=auth, json={"nombre": "X"}).status_code == 403
    r = client.patch("/usuarios/1", headers=auth, json={"cedula_profesional": "999"})
    assert r.status_code == 200 and r.json()["cedula_profesional"] == "999"
    assert r.json()["especialidad"] == "Dermatología"  # la de todos los médicos existentes
    r = client.patch("/usuarios/1", headers=auth, json={"especialidad": "Medicina estética"})
    assert r.json()["especialidad"] == "Medicina estética"
    assert client.patch("/usuarios/1", headers=auth, json={"especialidad": None}).status_code == 422


def test_cambiar_contrasena_pide_la_actual(client, auth):
    cambiar = lambda **datos: client.patch("/usuarios/1", headers=auth, json=datos)
    assert cambiar(contraseña="nuevaclave1").status_code == 422  # sin la actual
    assert cambiar(contraseña="nuevaclave1", contraseña_actual="mala").status_code == 403
    login = lambda clave: client.post("/auth/login", json={"correo": "zaulo.alcaraz@skinmed.test", "contraseña": clave})
    assert login("clave1234").status_code == 200  # no cambió
    assert cambiar(contraseña="nuevaclave1", contraseña_actual="clave1234").status_code == 200
    assert login("nuevaclave1").status_code == 200 and login("clave1234").status_code == 401
    # el alias viejo que la cambiaba sin pedir la actual ya no existe
    assert client.put("/usuarios/1/contrasena", headers=auth, json={"contraseña": "otraclave1"}).status_code in (404, 405)



def test_editar_cuenta_propia(client, auth):
    cambiar = lambda **datos: client.patch("/usuarios/1", headers=auth, json=datos)
    r = cambiar(nombre="Dr. Zaulo Alcaraz", cedula_profesional="5833903")
    assert r.status_code == 200 and r.json()["nombre"] == "Dr. Zaulo Alcaraz" and r.json()["rol"] == "medico"
    # El correo pide la contraseña actual y no puede repetirse
    assert cambiar(correo="nuevo@skinmed.test").status_code == 422
    assert cambiar(correo="nuevo@skinmed.test", contraseña_actual="mala").status_code == 403
    assert cambiar(correo="laura.mendez@skinmed.test", contraseña_actual="clave1234").status_code == 409
    r = cambiar(correo="Zaulo@SkinMed.test", contraseña_actual="clave1234")
    assert r.status_code == 200 and r.json()["correo"] == "zaulo@skinmed.test"
    assert client.post("/auth/login", json={"correo": "zaulo@skinmed.test", "contraseña": "clave1234"}).status_code == 200
    assert cambiar(rol="admin").json()["rol"] == "medico"  # el rol no se cambia uno mismo


def test_administracion_de_cuentas(client, auth):
    # Un médico no entra al módulo
    assert client.get("/admin/usuarios", headers=auth).status_code == 403
    assert client.post("/admin/usuarios", headers=auth, json={}).status_code == 403
    token = client.post("/auth/login", json={"correo": "admin@skinmed.test", "contraseña": "clave1234"}).json()["access_token"]
    adm = {"Authorization": f"Bearer {token}"}
    # Sin cédula profesional, el administrador solo administra: no entra al expediente (NOM-004)
    for ruta in ("/pacientes", "/pacientes/1", "/pacientes/1/notas", "/pacientes/1/historia-clinica", "/citas",
                 "/pacientes/1/sesiones-foto", "/pacientes/1/consentimientos"):
        assert client.get(ruta, headers=adm).status_code == 403, ruta
    assert client.post("/pacientes", headers=adm, json={"nombre": "X", "apellidos": "Y"}).status_code == 403
    assert client.post("/captura/sesiones/1/iniciar", headers=adm).status_code == 403
    assert client.get("/bitacora", headers=adm).status_code == 200  # la bitácora sí
    # Con cédula, el administrador también trabaja como médico
    admin_id = client.get("/auth/me", headers=adm).json()["id"]
    assert client.patch(f"/admin/usuarios/{admin_id}", headers=adm, json={"cedula_profesional": "7654321"}).status_code == 200
    assert client.get("/pacientes", headers=adm).status_code == 200
    # Y un médico al que le quitan la cédula deja de entrar
    assert client.patch("/admin/usuarios/2", headers=adm, json={"cedula_profesional": None}).status_code == 200
    laura = client.post("/auth/login", json={"correo": "laura.mendez@skinmed.test", "contraseña": "clave1234"}).json()["access_token"]
    assert client.get("/pacientes", headers={"Authorization": f"Bearer {laura}"}).status_code == 403
    assert {u["correo"] for u in client.get("/admin/usuarios", headers=adm).json()} >= {"admin@skinmed.test", "laura.mendez@skinmed.test"}

    nuevo = {"nombre": "Dra. Ana Ruiz", "correo": "ana@skinmed.test", "contraseña": "temporal123", "cedula_profesional": "111"}
    r = client.post("/admin/usuarios", headers=adm, json=nuevo)
    assert r.status_code == 201 and r.json()["rol"] == "medico" and r.json()["especialidad"] == "Dermatología"
    ana = r.json()["id"]
    assert client.post("/admin/usuarios", headers=adm, json=nuevo).status_code == 409
    assert client.post("/auth/login", json={"correo": "ana@skinmed.test", "contraseña": "temporal123"}).status_code == 200

    # Contraseña temporal nueva, desactivar y reactivar
    assert client.patch(f"/admin/usuarios/{ana}", headers=adm, json={"contraseña": "otra12345"}).status_code == 200
    assert client.post("/auth/login", json={"correo": "ana@skinmed.test", "contraseña": "otra12345"}).status_code == 200
    assert client.patch(f"/admin/usuarios/{ana}", headers=adm, json={"activo": False}).json()["activo"] is False
    assert client.post("/auth/login", json={"correo": "ana@skinmed.test", "contraseña": "otra12345"}).status_code == 401
    assert client.patch(f"/admin/usuarios/{ana}", headers=adm, json={"rol": "admin", "activo": True}).json()["rol"] == "admin"
    assert client.patch(f"/admin/usuarios/{ana}", headers=adm, json={"nombre": None}).status_code == 422

    # El administrador no se puede quitar el rol ni desactivarse a sí mismo
    yo = client.get("/auth/me", headers=adm).json()["id"]
    assert client.patch(f"/admin/usuarios/{yo}", headers=adm, json={"rol": "medico"}).status_code == 409
    assert client.patch(f"/admin/usuarios/{yo}", headers=adm, json={"activo": False}).status_code == 409
    alta = [f for f in client.get("/bitacora", headers=adm).json() if f["tabla"] == "usuarios" and f["registro_id"] == ana]
    assert {f["accion"] for f in alta} >= {"alta", "modificacion"}


# ---------- Pacientes ----------
def test_lista_busqueda_y_proxima_revaloracion(client, auth):
    todos = client.get("/pacientes", headers=auth).json()
    assert len(todos) == 5
    maria = client.get("/pacientes", headers=auth, params={"q": "lópez"}).json()
    assert [p["folio"] for p in maria] == ["PAC-000001"]
    assert client.get("/pacientes", headers=auth, params={"q": "PAC-000002"}).json()[0]["proxima_revaloracion"]
    assert client.get("/pacientes", headers=auth, params={"q": "Torres"}).json()[0]["proxima_revaloracion"]
    assert client.get("/pacientes", headers=auth, params={"q": "Castro"}).json()[0]["proxima_revaloracion"] is None


def test_busqueda_sin_acentos_ni_mayusculas(client, auth):
    buscar = lambda q: [p["folio"] for p in client.get("/pacientes", headers=auth, params={"q": q}).json()]
    assert buscar("lopez garcia") == buscar("LÓPEZ GARCÍA") == buscar("López") == ["PAC-000001"]
    assert buscar("maria") == ["PAC-000001"]  # María
    assert buscar("pac-000001") == ["PAC-000001"]


def test_busqueda_trata_los_comodines_como_texto(client, auth):
    buscar = lambda q: client.get("/pacientes", headers=auth, params={"q": q}).json()
    assert buscar("%") == [] and buscar("_") == [] and buscar("\\") == []  # antes "%" y "_" traían a todos
    assert [p["folio"] for p in buscar("PAC-00000_")] == []
    assert [p["folio"] for p in buscar("PAC-000001")] == ["PAC-000001"]


def test_alta_baja_y_sin_borrado(client, auth):
    r = client.post("/pacientes", headers=auth, json={"nombre": "Luis", "apellidos": "Pérez", "sexo": "M",
                                                       "estado_civil": "Casado(a)", "contacto_emergencia": "Ana Pérez · 667 765 4321"})
    assert r.json()["contacto_emergencia"] == "Ana Pérez · 667 765 4321" and r.json()["estado_civil"] == "Casado(a)"
    assert r.status_code == 201 and r.json()["folio"] == "PAC-000006"
    pid = r.json()["id"]
    assert client.post("/pacientes", headers=auth, json={"nombre": "A", "apellidos": "B", "sexo": "X"}).status_code == 422
    assert client.patch(f"/pacientes/{pid}", headers=auth, json={"nombre": None}).status_code == 422
    assert client.patch(f"/pacientes/{pid}", headers=auth, json={"activo": False}).json()["activo"] is False
    assert pid not in [p["id"] for p in client.get("/pacientes", headers=auth).json()]
    assert client.post(f"/pacientes/{pid}/notas", headers=auth, json={"motivo": "x", "evolucion": "x"}).status_code == 409
    assert client.delete(f"/pacientes/{pid}", headers=auth).status_code == 405
    assert client.get("/pacientes/999", headers=auth).status_code == 404


# ---------- Historia clínica y notas ----------
def test_historia_clinica(client, auth):
    assert client.get("/pacientes/1/historia-clinica", headers=auth).json()["medico"]["nombre"].startswith("Dr.")
    assert client.get("/pacientes/4/historia-clinica", headers=auth).status_code == 404
    r = client.post("/pacientes/4/historia-clinica", headers=auth, json={"diagnostico": "Acné", "presion_arterial": "110/70", "peso_kg": 58.5})
    assert r.status_code == 201 and r.json()["peso_kg"] == 58.5
    assert client.post("/pacientes/4/historia-clinica", headers=auth, json={}).status_code == 409
    assert client.patch("/pacientes/4/historia-clinica", headers=auth, json={"pronostico": "Bueno"}).json()["pronostico"] == "bueno"
    assert client.patch("/pacientes/4/historia-clinica", headers=auth, json={"pronostico": "Favorable"}).status_code == 422
    assert client.post("/pacientes/5/historia-clinica", headers=auth, json={"presion_arterial": "alta"}).status_code == 422


def test_historia_clinica_estructurada(client, auth):
    h = client.get("/pacientes/1/historia-clinica", headers=auth).json()
    assert h["fototipo"] == "III" and h["tipo_piel"] == "mixta" and h["pronostico"] == "bueno"
    assert h["imc"] == 23.0  # 62.5 kg / 1.65 m²
    assert h["heredofamiliares"][0] == {"enfermedad": "Diabetes", "presente": True, "familiares": ["madre", "abuelo_paterno"], "parentesco": "tipo 2"}
    assert h["patologicos"]["varicela"] == {"presente": True, "detalle": "1995"}
    assert h["patologicos"]["cirugias"] == {"presente": True, "detalle": "Rinoplastia, 2019"}
    assert h["patologicos"]["transfusiones"] == {"presente": None, "detalle": None}  # no se preguntó
    assert h["gineco_obstetricos"]["fum"] == "2026-11-05"

    cuerpo = {
        "heredofamiliares": [{"enfermedad": "Hipertensión arterial", "familiares": ["padre", "hermanos"]}],
        "no_patologicos": {"drogas": {"presente": True, "detalle": "Marihuana", "fecha_inicio": "2015-01-01", "fecha_fin": "2018-06-30"},
                           "exposicion_solar": {"presente": True}},
        "gineco_obstetricos": {"fum": "2026-11-20", "gestas": 2, "partos": 1, "cesareas": 1, "abortos": 0, "metodo_anticonceptivo": "DIU"},
        "presion_arterial_derecha": "120/80", "presion_arterial_izquierda": "118/78",
        "exploracion_sistemas": {"oseo": "Sin alteraciones"},
        "fototipo": "IV", "tipo_piel": "seca", "peso_kg": 70, "talla_cm": 170,
    }
    r = client.post("/pacientes/4/historia-clinica", headers=auth, json=cuerpo)
    assert r.status_code == 201, r.text
    h = r.json()
    assert h["no_patologicos"]["drogas"]["fecha_fin"] == "2018-06-30" and h["imc"] == 24.2
    assert h["presion_arterial_izquierda"] == "118/78" and h["exploracion_sistemas"]["circulatorio"] is None
    # Marcar familiares implica que la enfermedad está presente
    assert h["heredofamiliares"][0] == {"enfermedad": "Hipertensión arterial", "presente": True, "familiares": ["padre", "hermanos"], "parentesco": None}
    # PATCH de una sección reemplaza esa sección y deja las demás
    h = client.patch("/pacientes/4/historia-clinica", headers=auth, json={"tipo_piel": "grasa"}).json()
    assert h["tipo_piel"] == "grasa" and h["gineco_obstetricos"]["gestas"] == 2
    filas = client.get("/bitacora", headers=auth, params={"paciente_id": 4}).json()
    assert any(f["detalle"] == {"campos": ["tipo_piel"]} for f in filas)

    invalidos = [
        {"fototipo": "VII"}, {"tipo_piel": "aceitosa"}, {"presion_arterial_derecha": "alta"},
        {"gineco_obstetricos": {"gestas": -1}},
        {"no_patologicos": {"drogas": {"fecha_inicio": "2020-01-01", "fecha_fin": "2019-01-01"}}},
        {"heredofamiliares": [{"enfermedad": "Diabetes"}, {"enfermedad": "diabetes"}]},
        {"heredofamiliares": [{"presente": True}]},
        {"heredofamiliares": [{"enfermedad": "Asma", "presente": False, "familiares": ["madre"]}]},
        {"heredofamiliares": [{"enfermedad": "Asma", "familiares": ["madre", "madre"]}]},
        {"heredofamiliares": [{"enfermedad": "Asma", "familiares": ["tia"]}]},
    ]
    for datos in invalidos:
        assert client.patch("/pacientes/4/historia-clinica", headers=auth, json=datos).status_code == 422, datos


def test_datos_generales_del_paciente(client, auth):
    r = client.post("/pacientes", headers=auth, json={"nombre": "Eva", "apellidos": "Núñez", "escolaridad": "Licenciatura",
                                                       "lugar_nacimiento": "Mazatlán", "entidad": "Sinaloa", "grupo_sanguineo": "O+"})
    assert r.status_code == 201 and r.json()["grupo_sanguineo"] == "O+" and r.json()["entidad"] == "Sinaloa"
    assert client.patch(f"/pacientes/{r.json()['id']}", headers=auth, json={"grupo_sanguineo": "Z+"}).status_code == 422


def test_notas_con_procedimientos_y_correccion(client, auth):
    cuerpo = {"motivo": "Arrugas en la frente", "evolucion": "Aplicación sin complicaciones", "presion_arterial": "115/75",
              "procedimientos": [{"zona": "Frente", "producto": "Toxina", "cantidad": 20, "unidad": "U"}]}
    # El paciente 2 solo firmó la carta de peeling químico: la toxina se rechaza y no se guarda nada
    r = client.post("/pacientes/2/notas", headers=auth, json=cuerpo)
    assert r.status_code == 409 and "Toxina" in r.json()["detail"]
    cuerpo["procedimientos"] = [{"zona": "Pómulos", "producto": "Peeling quimico", "cantidad": 20, "unidad": "U"}]
    r = client.post("/pacientes/2/notas", headers=auth, json=cuerpo)
    assert r.status_code == 201
    nota = r.json()
    assert nota["medico"]["id"] == 1 and nota["procedimientos"][0]["cantidad"] == 20
    assert nota["motivo"] == "Arrugas en la frente"
    corr = client.post("/pacientes/2/notas", headers=auth, json={"motivo": "Corrección", "evolucion": "Corrección", "corrige_nota_id": nota["id"]})
    assert corr.status_code == 201 and corr.json()["corrige_nota_id"] == nota["id"]
    # una nota de otro paciente no se puede corregir desde este expediente
    assert client.post("/pacientes/1/notas", headers=auth, json={"motivo": "x", "evolucion": "x", "corrige_nota_id": nota["id"]}).status_code == 422
    assert client.post("/pacientes/2/notas", headers=auth, json={"motivo": "x", "evolucion": "x", "procedimientos": [{"zona": "a", "producto": "b", "cantidad": 0, "unidad": "U"}]}).status_code == 422
    assert client.put(f"/notas/{nota['id']}", headers=auth, json=cuerpo).status_code == 405  # las notas no se editan
    assert len(client.get("/pacientes/2/notas", headers=auth).json()) == 3
    assert client.get(f"/notas/{nota['id']}", headers=auth).json()["evolucion"] == cuerpo["evolucion"]


def test_motivo_de_consulta_es_obligatorio(client, auth):
    sin_motivo = {"evolucion": "Revisión"}
    assert client.post("/pacientes/2/notas", headers=auth, json=sin_motivo).status_code == 422
    assert client.post("/pacientes/2/notas", headers=auth, json={**sin_motivo, "motivo": ""}).status_code == 422
    # las notas del seed traen motivo; una nota anterior a la migración 0003 lo tendría en null
    assert all(n["motivo"] for n in client.get("/pacientes/2/notas", headers=auth).json())


def test_ultima_visita_es_la_nota_mas_reciente(client, auth):
    por_folio = lambda folio: client.get("/pacientes", headers=auth, params={"q": folio}).json()[0]
    assert por_folio("PAC-000004")["ultima_visita"] is None  # sin notas
    antes = por_folio("PAC-000001")["ultima_visita"]
    notas = client.get("/pacientes/1/notas", headers=auth).json()
    assert antes == notas[0]["fecha"]  # la más reciente (el seed tiene dos)
    nueva = client.post("/pacientes/1/notas", headers=auth, json={"motivo": "Retoque", "evolucion": "Sin cambios"}).json()
    assert por_folio("PAC-000001")["ultima_visita"] == nueva["fecha"]


# ---------- Consentimientos y fotos ----------
def test_consentimientos(client, auth):
    base = {"tipo": "tratamiento", "tratamiento": "Peeling", "texto_carta": "Acepto", "firma_base64": "data:image/png;base64," + PNG}
    r = client.post("/pacientes/4/consentimientos", headers=auth, json=base)
    assert r.status_code == 201 and r.json()["firma_url"].endswith("/firma")
    assert client.get(r.json()["firma_url"], headers=auth).content.startswith(b"\x89PNG")
    assert client.post("/pacientes/4/consentimientos", headers=auth, json={**base, "tratamiento": None}).status_code == 422
    assert client.post("/pacientes/4/consentimientos", headers=auth, json={**base, "firma_base64": "no-es-base64!!"}).status_code == 422
    jpg64 = base64.b64encode(JPG).decode()
    assert client.post("/pacientes/4/consentimientos", headers=auth, json={**base, "firma_base64": jpg64}).status_code == 422
    assert len(client.get("/pacientes/4/consentimientos", headers=auth).json()) == 1


def test_si_falla_la_base_no_quedan_firmas_sueltas(client, auth, tmp_path, monkeypatch):
    from app.routers import archivos

    def falla(*args, **kwargs):
        raise RuntimeError("la base se cayó")

    monkeypatch.setattr(archivos, "registrar", falla)
    datos = {"tipo": "tratamiento", "tratamiento": "Peeling", "texto_carta": "Acepto", "firma_base64": PNG,
             "testigo1_nombre": "Ana", "testigo1_firma_base64": PNG}
    with pytest.raises(RuntimeError):
        client.post("/pacientes/4/consentimientos", headers=auth, json=datos)
    carpeta = tmp_path / "storage" / "firmas" / "4"
    assert not carpeta.exists() or not any(carpeta.iterdir())
    monkeypatch.undo()
    assert client.get("/pacientes/4/consentimientos", headers=auth).json() == []


def _png_real() -> str:
    from io import BytesIO

    from PIL import Image
    buf = BytesIO()
    Image.new("RGB", (120, 40), "white").save(buf, "PNG")
    return base64.b64encode(buf.getvalue()).decode()


def test_consentimiento_con_lugar_testigos_y_copia_del_medico(client, auth):
    firma = _png_real()
    base = {"tipo": "tratamiento", "tratamiento": "Peeling", "texto_carta": "Acepto “el tratamiento” — con riesgos…",
            "firma_base64": firma, "lugar": "Culiacán, Sinaloa"}
    testigos = {"testigo1_nombre": "Ana Ruiz", "testigo1_firma_base64": firma,
                "testigo2_nombre": "Luis Soto", "testigo2_firma_base64": firma}
    r = client.post("/pacientes/4/consentimientos", headers=auth, json={**base, **testigos})
    assert r.status_code == 201, r.text
    c = r.json()
    assert c["lugar"] == "Culiacán, Sinaloa" and c["medico_cedula"] == "12345678"
    assert [t["nombre"] for t in c["testigos"]] == ["Ana Ruiz", "Luis Soto"]
    assert "testigo1_nombre" not in c
    assert client.get(c["testigos"][1]["firma_url"], headers=auth).content.startswith(b"\x89PNG")
    assert client.get(f"/consentimientos/{c['id']}/testigos/3/firma", headers=auth).status_code == 422

    # sin testigos también se puede (las cartas de fotografía no los llevan)
    sin = client.post("/pacientes/4/consentimientos", headers=auth, json=base).json()
    assert sin["testigos"] == [] and client.get(f"/consentimientos/{sin['id']}/testigos/1/firma", headers=auth).status_code == 404

    # un testigo lleva nombre y firma; una firma mala no deja nada guardado
    assert client.post("/pacientes/4/consentimientos", headers=auth,
                       json={**base, "testigo1_nombre": "Ana Ruiz"}).status_code == 422
    assert client.post("/pacientes/4/consentimientos", headers=auth,
                       json={**base, **testigos, "testigo2_firma_base64": "no-es-base64!!"}).status_code == 422
    assert len(client.get("/pacientes/4/consentimientos", headers=auth).json()) == 2

    # la carta conserva el nombre del médico aunque después cambie su perfil
    client.patch("/usuarios/1", headers=auth, json={"nombre": "Dr. Otro Nombre"})
    cartas = client.get("/pacientes/4/consentimientos", headers=auth).json()
    assert all(x["medico_nombre"] == "Dr. Zaulo Emmanuel Alcaraz Hernandez" for x in cartas)


def test_pdf_del_consentimiento(client, auth):
    firma = _png_real()
    c = client.post("/pacientes/4/consentimientos", headers=auth, json={
        "tipo": "tratamiento", "tratamiento": "Ácido hialurónico", "texto_carta": "Declaro “haber sido informado”…\n" * 40,
        "firma_base64": firma, "lugar": "Culiacán", "testigo1_nombre": "Ana Ruiz", "testigo1_firma_base64": firma}).json()
    r = client.get(c["pdf_url"], headers=auth)
    assert r.status_code == 200 and r.headers["content-type"] == "application/pdf"
    assert r.content.startswith(b"%PDF") and "PAC-000004" in r.headers["content-disposition"]
    assert client.get("/bitacora", headers=auth, params={"paciente_id": 4}).json()[0]["detalle"] == {"pdf": True}
    # las cartas del seed apuntan a firmas que no existen: el PDF sale igual, sin la imagen
    assert client.get("/consentimientos/1/pdf", headers=auth).content.startswith(b"%PDF")
    assert client.get("/consentimientos/999/pdf", headers=auth).status_code == 404
    assert client.get(c["pdf_url"]).status_code == 401


def test_firma_de_la_ficha(client, auth):
    """Paso 3 del modo captura: el paciente firma que su ficha es verdadera; no lleva tratamiento ni respuesta."""
    r = client.post("/pacientes/2/consentimientos", headers=auth, json={
        "tipo": "ficha", "texto_carta": "Declaro que la información de mi ficha es verdadera.", "firma_base64": _png_real()})
    assert r.status_code == 201, r.text
    assert r.json()["tipo"] == "ficha" and r.json()["tratamiento"] is None
    assert client.get(r.json()["pdf_url"], headers=auth).content.startswith(b"%PDF")
    # una carta de tratamiento sigue exigiendo el tratamiento
    assert client.post("/pacientes/2/consentimientos", headers=auth, json={
        "tipo": "tratamiento", "texto_carta": "x", "firma_base64": _png_real()}).status_code == 422


def test_pdf_sigue_la_plantilla_del_consultorio():
    """Logo de la carta en papel y el texto de la pantalla de firma con su título en negritas."""
    from types import SimpleNamespace
    from app import pdf
    assert pdf.LOGO.exists()
    carta = SimpleNamespace(
        tipo="tratamiento", tratamiento="Toxina botulínica", respuesta="acepta", lugar=None,
        texto_carta=f"{pdf.TITULO_PLANTILLA}\nAutorización Procedimiento\nLa Ley General de Salud…\nYo María…\n"
                    "Médico: Dr. Alcaraz · Céd. Prof. 1",
        medico_nombre="Dr. Alcaraz", medico_cedula="1", fecha_firma=datetime.now(timezone.utc),
        testigo1_nombre="Ana Ruiz", testigo2_nombre="Luis Soto")
    paciente = SimpleNamespace(nombre="María", apellidos="López", folio="PAC-000001")
    assert pdf.carta_pdf(carta, paciente, {"paciente": None, "testigo1": base64.b64decode(_png_real())}).startswith(b"%PDF")


def test_fotos_exigen_consentimiento_y_un_angulo_por_sesion(client, auth):
    # el paciente 2 solo tiene consentimiento de tratamiento
    assert client.post("/pacientes/2/sesiones-foto", headers=auth, json={}).status_code == 403
    client.post("/pacientes/2/consentimientos", headers=auth, json={
        "tipo": "fotografia", "respuesta": "acepta", "texto_carta": "Autorizo", "firma_base64": PNG})
    sesion = client.post("/pacientes/2/sesiones-foto", headers=auth, json={"nota_id": 2})
    assert sesion.status_code == 201
    sid = sesion.json()["id"]
    assert client.post("/pacientes/2/sesiones-foto", headers=auth, json={"nota_id": 1}).status_code == 422  # nota de otro paciente

    subir = lambda angulo, datos=JPG: client.post(f"/sesiones-foto/{sid}/fotografias", headers=auth,
                                                  data={"angulo": angulo}, files={"archivo": ("f.jpg", datos, "image/jpeg")})
    r = subir("frente")
    assert r.status_code == 201 and r.json()["archivo_url"].endswith("/archivo")
    assert client.get(r.json()["archivo_url"], headers=auth).content == JPG
    assert subir("frente").status_code == 409
    assert subir("arriba").status_code == 422
    assert subir("perfil_derecho", b"esto no es una imagen").status_code == 422
    galeria = client.get("/pacientes/2/sesiones-foto", headers=auth).json()
    assert len(galeria) == 1 and len(galeria[0]["fotografias"]) == 1


def test_dos_subidas_del_mismo_angulo_no_se_pisan(client, auth, tmp_path, monkeypatch):
    """Simula la carrera: mientras esta subida guarda su archivo, otra subida del mismo ángulo termina primero."""
    from app.routers import archivos

    client.post("/pacientes/2/consentimientos", headers=auth, json={
        "tipo": "fotografia", "respuesta": "acepta", "texto_carta": "Autorizo", "firma_base64": PNG})
    sid = client.post("/pacientes/2/sesiones-foto", headers=auth, json={}).json()["id"]
    subir = lambda datos: client.post(f"/sesiones-foto/{sid}/fotografias", headers=auth, data={"angulo": "frente"},
                                      files={"archivo": ("f.jpg", datos, "image/jpeg")})
    primera = JPG + b"primera"
    guardar_real = storage.guardar

    def guardar_y_ganar_la_carrera(ruta, contenido):
        guardar_real(ruta, contenido)
        monkeypatch.setattr(archivos.storage, "guardar", guardar_real)
        assert subir(primera).status_code == 201  # la otra subida llega y termina antes

    monkeypatch.setattr(archivos.storage, "guardar", guardar_y_ganar_la_carrera)
    assert subir(JPG + b"segunda").status_code == 409
    fotos = client.get("/pacientes/2/sesiones-foto", headers=auth).json()[0]["fotografias"]
    assert len(fotos) == 1
    assert client.get(fotos[0]["archivo_url"], headers=auth).content == primera  # la primera sigue intacta
    assert len(list((tmp_path / "storage" / "fotos" / "2" / str(sid)).iterdir())) == 1  # sin archivo suelto


def test_autorizacion_de_fotos_depende_de_la_ultima_respuesta(client, auth):
    base = {"tipo": "fotografia", "texto_carta": "Autorización", "firma_base64": PNG}
    firmar = lambda **extra: client.post("/pacientes/4/consentimientos", headers=auth, json={**base, **extra})
    abrir = lambda: client.post("/pacientes/4/sesiones-foto", headers=auth, json={})
    assert firmar().status_code == 422  # sin respuesta no se registra
    assert firmar(respuesta="quizá").status_code == 422
    r = firmar(respuesta="rechaza")
    assert r.status_code == 201 and r.json()["respuesta"] == "rechaza" and r.json()["medico_nombre"]
    assert client.get(r.json()["firma_url"]).status_code == 401  # la firma exige sesión
    assert abrir().status_code == 403
    assert firmar(respuesta="acepta").status_code == 201
    sesion = abrir()
    assert sesion.status_code == 201
    assert firmar(respuesta="rechaza").status_code == 201  # cambia de opinión
    assert abrir().status_code == 403
    r = client.post(f"/sesiones-foto/{sesion.json()['id']}/fotografias", headers=auth,
                    data={"angulo": "frente"}, files={"archivo": ("f.jpg", JPG, "image/jpeg")})
    assert r.status_code == 403  # tampoco en una sesión ya abierta


def test_galeria_del_seed_y_archivo_faltante(client, auth):
    galeria = client.get("/pacientes/1/sesiones-foto", headers=auth).json()
    assert len(galeria) == 2 and len(galeria[0]["fotografias"]) == 3
    # el seed apunta a rutas que no existen en disco
    assert client.get(f"/fotografias/{galeria[0]['fotografias'][0]['id']}/archivo", headers=auth).status_code == 404


# ---------- Citas y bitácora ----------
def test_citas(client, auth):
    assert len(client.get("/citas", headers=auth).json()) == 6
    assert len(client.get("/citas", headers=auth, params={"estado": "cancelada"}).json()) == 1
    r = client.post("/citas", headers=auth, json={"paciente_id": 4, "fecha_hora": "2027-01-15T10:30:00", "tipo": "revaloracion"})
    assert r.status_code == 201 and r.json()["medico_id"] == 1 and r.json()["fecha_hora"].startswith("2027-01-15T17:30:00")  # 10:30 de Sinaloa = 17:30 UTC
    cid = r.json()["id"]
    assert client.get("/pacientes", headers=auth, params={"q": "Castro"}).json()[0]["proxima_revaloracion"]
    assert client.patch(f"/citas/{cid}", headers=auth, json={"estado": "cancelada"}).json()["estado"] == "cancelada"
    assert client.patch(f"/citas/{cid}", headers=auth, json={"estado": "perdida"}).status_code == 422
    assert client.post("/citas", headers=auth, json={"paciente_id": 4, "fecha_hora": "2027-01-15T10:30:00", "tipo": "otra"}).status_code == 422
    # Días que ya pasaron: ni agendar ni reprogramar. Hoy sí, aunque la hora ya haya pasado.
    ayer = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()
    r = client.post("/citas", headers=auth, json={"paciente_id": 4, "fecha_hora": ayer, "tipo": "consulta"})
    assert r.status_code == 422 and "ya pasó" in r.json()["detail"]
    assert client.patch(f"/citas/{cid}", headers=auth, json={"fecha_hora": ayer}).status_code == 422
    ahora = datetime.now(timezone.utc).isoformat()
    assert client.post("/citas", headers=auth, json={"paciente_id": 4, "fecha_hora": ahora, "tipo": "consulta"}).status_code == 201
    assert client.post("/citas", headers=auth, json={"paciente_id": 4, "fecha_hora": "2027-01-15T10:30:00", "tipo": "consulta", "medico_id": 99}).status_code == 422
    assert client.patch("/citas/999", headers=auth, json={"notas": "x"}).status_code == 404


def test_revaloraciones_pendientes(client, auth):
    pendientes = client.get("/citas/revaloraciones-pendientes", headers=auth).json()
    assert pendientes and all(c["tipo"] == "revaloracion" and c["estado"] == "programada" for c in pendientes)
    assert [c["fecha_hora"] for c in pendientes] == sorted(c["fecha_hora"] for c in pendientes)
    primera = f"/citas/{pendientes[0]['id']}"
    # Una cita de un día que todavía no llega no puede estar atendida
    r = client.patch(primera, headers=auth, json={"estado": "atendida"})
    assert r.status_code == 409 and "todavía no llega" in r.json()["detail"]
    hace_un_rato = (datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat()
    assert client.patch(primera, headers=auth, json={"fecha_hora": hace_un_rato, "estado": "atendida"}).status_code == 200
    assert len(client.get("/citas/revaloraciones-pendientes", headers=auth).json()) == len(pendientes) - 1


def test_fotos_de_seguimiento_cierran_la_revaloracion_de_hoy(client, auth):
    client.post("/pacientes/2/consentimientos", headers=auth, json={
        "tipo": "fotografia", "respuesta": "acepta", "texto_carta": "Autorizo", "firma_base64": PNG})
    cita = next(c for c in client.get("/citas", headers=auth, params={"paciente_id": 2}).json() if c["tipo"] == "revaloracion")
    estado = lambda: next(c for c in client.get("/citas", headers=auth, params={"paciente_id": 2}).json()
                          if c["id"] == cita["id"])["estado"]
    # Fotos "antes" de una consulta: no cierran nada
    assert client.post("/pacientes/2/sesiones-foto", headers=auth, json={"nota_id": 2}).status_code == 201
    # Seguimiento con la revaloración todavía en el futuro: tampoco
    assert client.post("/pacientes/2/sesiones-foto", headers=auth, json={}).status_code == 201
    assert estado() == "programada"
    # El día de la revaloración, las fotos de seguimiento la marcan como atendida y queda en la bitácora
    client.patch(f"/citas/{cita['id']}", headers=auth,
                 json={"fecha_hora": (datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat()})
    assert client.post("/pacientes/2/sesiones-foto", headers=auth, json={}).status_code == 201
    assert estado() == "atendida"
    registro = client.get("/bitacora", headers=auth, params={"paciente_id": 2}).json()
    assert any(f["detalle"] == {"campos": ["estado"], "motivo": "fotos de revaloración"} for f in registro)


@pytest.fixture()
def buzon(monkeypatch):
    """Gmail 'configurado', pero los correos se guardan en una lista en lugar de enviarse."""
    monkeypatch.setenv("GMAIL_USUARIO", "consultorio@gmail.com")
    monkeypatch.setenv("GMAIL_CONTRASENA_APP", "abcd efgh ijkl mnop")
    enviados = []
    monkeypatch.setattr(correo, "enviar", lambda destino, asunto, texto, html=None:
                        enviados.append({"destino": destino, "asunto": asunto, "texto": texto, "html": html}))
    return enviados


def test_recordatorios_por_gmail(client, auth, buzon):
    assert client.get("/citas/recordatorios/configuracion", headers=auth).json() == {"activos": True}
    pronto = (datetime.now(timezone.utc) + timedelta(hours=3)).isoformat()
    con = client.post("/citas", headers=auth, json={"paciente_id": 1, "fecha_hora": pronto, "tipo": "consulta"}).json()
    sin = client.post("/citas", headers=auth, json={"paciente_id": 3, "fecha_hora": pronto, "tipo": "revaloracion"}).json()

    # Solo las citas de las próximas 24 h: las del seed son de 2 días en adelante.
    r = client.post("/citas/recordatorios/enviar", headers=auth)
    assert r.status_code == 200 and r.json() == {"enviados": 1, "sin_correo": 1, "fallidos": 0}
    assert [m["destino"] for m in buzon] == ["maria.lopez@mail.test"]
    assert "María" in buzon[0]["texto"] and "Recordatorio" in buzon[0]["asunto"]
    assert "Siguiente aplicación" not in buzon[0]["texto"]  # nunca las notas de la cita
    # No se repite
    assert client.post("/citas/recordatorios/enviar", headers=auth).json()["enviados"] == 0
    cita = next(c for c in client.get("/citas", headers=auth, params={"paciente_id": 1}).json() if c["id"] == con["id"])
    assert cita["recordatorio_enviado"] is True
    bitacora = client.get("/bitacora", headers=auth, params={"paciente_id": 1, "accion": "modificacion"}).json()
    assert any(f["tabla"] == "citas" and f["registro_id"] == con["id"] for f in bitacora)

    # Reprogramar vuelve a dejar pendiente el recordatorio
    despues = (datetime.now(timezone.utc) + timedelta(hours=5)).isoformat()
    assert client.patch(f"/citas/{con['id']}", headers=auth, json={"fecha_hora": despues}).json()["recordatorio_enviado"] is False

    # Envío manual de una cita
    r = client.post(f"/citas/{con['id']}/recordatorio", headers=auth)
    assert r.status_code == 200 and r.json()["recordatorio_enviado"] is True and len(buzon) == 2
    assert client.post(f"/citas/{sin['id']}/recordatorio", headers=auth).status_code == 409  # sin correo
    client.patch(f"/citas/{con['id']}", headers=auth, json={"estado": "cancelada"})
    assert client.post(f"/citas/{con['id']}/recordatorio", headers=auth).status_code == 409
    assert client.post("/citas/999/recordatorio", headers=auth).status_code == 404


def test_recordatorios_sin_gmail(client, auth):
    assert client.get("/citas/recordatorios/configuracion", headers=auth).json() == {"activos": False}
    r = client.post("/citas/recordatorios/enviar", headers=auth)
    assert r.status_code == 503 and "GMAIL" not in r.json()["detail"]  # el médico no ve nombres de variables
    assert client.post("/citas/2/recordatorio", headers=auth).status_code == 503
    assert client.get("/citas/recordatorios/configuracion").status_code == 401


def test_cron_de_recordatorios(client, buzon, monkeypatch):
    assert client.get("/citas/recordatorios/cron").status_code == 404  # sin CRON_SECRET no existe
    monkeypatch.setenv("CRON_SECRET", "secreto-del-cron")
    assert client.get("/citas/recordatorios/cron", headers={"Authorization": "Bearer otro"}).status_code == 401
    r = client.get("/citas/recordatorios/cron", headers={"Authorization": "Bearer secreto-del-cron"})
    assert r.status_code == 200 and set(r.json()) == {"enviados", "sin_correo", "fallidos"}


# ---------- Modo captura ----------
def test_modo_captura(client, auth):
    r = client.post("/captura/sesiones/3/iniciar", headers=auth)
    assert r.status_code == 201 and r.json()["paciente"]["id"] == 3
    sid = r.json()["sesion_id"]
    assert sid.startswith("3-")
    r = client.put(f"/captura/sesiones/{sid}/ficha", headers=auth, json={"telefono": "6671230000"})
    assert r.status_code == 200 and r.json()["telefono"] == "6671230000"
    assert client.put("/captura/sesiones/abc/ficha", headers=auth, json={}).status_code == 422
    assert client.post(f"/captura/sesiones/{sid}/finalizar", headers=auth, json={"contraseña": "mala"}).status_code == 403
    r = client.post(f"/captura/sesiones/{sid}/finalizar", headers=auth, json={"contraseña": "clave1234"})
    assert r.json() == {"finalizada": True, "paciente_id": 3}
    fin = client.get("/bitacora", headers=auth, params={"paciente_id": 3}).json()[0]
    assert fin["detalle"] == {"modo_captura": "fin"}


def test_sesion_de_captura_firmada(client, auth, monkeypatch):
    from app.routers import captura

    sid = client.post("/captura/sesiones/1/iniciar", headers=auth).json()["sesion_id"]
    ficha = lambda s, h=auth: client.put(f"/captura/sesiones/{s}/ficha", headers=h, json={"telefono": "6670000000"})
    assert ficha(sid).status_code == 200
    # No se puede inventar ni pasar a otro paciente: la firma ya no coincide
    otro_paciente = "2-" + sid.split("-", 1)[1]
    assert ficha(otro_paciente).status_code == 403
    assert client.put(f"/captura/sesiones/{otro_paciente}/antecedentes", headers=auth, json={}).status_code == 403
    assert ficha(sid[:-1] + ("0" if sid[-1] != "0" else "1")).status_code == 403
    assert ficha("1-" + "a" * 32).status_code == 422  # el formato viejo ya no sirve para escribir
    # Solo el médico que entregó la tablet
    laura = client.post("/auth/login", json={"correo": "laura.mendez@skinmed.test", "contraseña": "clave1234"}).json()
    assert ficha(sid, {"Authorization": f"Bearer {laura['access_token']}"}).status_code == 403
    # Vencida: ya no guarda, pero el médico siempre puede recuperar la tablet
    monkeypatch.setattr(captura, "DURACION_SEGUNDOS", -1)
    vencida = client.post("/captura/sesiones/1/iniciar", headers=auth).json()["sesion_id"]
    r = ficha(vencida)
    assert r.status_code == 403 and "venció" in r.json()["detail"]
    r = client.post(f"/captura/sesiones/{vencida}/finalizar", headers=auth, json={"contraseña": "clave1234"})
    assert r.json() == {"finalizada": True, "paciente_id": 1}


def test_antecedentes_en_modo_captura(client, auth):
    # Paciente 4 sin historia: la crea con lo que contestó el paciente, a nombre del médico
    sid = client.post("/captura/sesiones/4/iniciar", headers=auth).json()["sesion_id"]
    r = client.put(f"/captura/sesiones/{sid}/antecedentes", headers=auth, json={
        "heredofamiliares": [{"enfermedad": "Diabetes", "presente": True, "familiares": ["padre"]}],
        "no_patologicos": {"tabaquismo": {"presente": False}, "drogas": {"presente": True, "fecha_inicio": "2020-01-01"}},
        "gineco_obstetricos": {"embarazo_actual": False, "fum": "2026-11-20"}})
    assert r.status_code == 200, r.text
    h = r.json()
    assert h["heredofamiliares"][0]["familiares"] == ["padre"] and h["medico"]["id"] == 1
    assert h["no_patologicos"]["drogas"]["fecha_inicio"] == "2020-01-01" and h["diagnostico"] is None
    alta = client.get("/bitacora", headers=auth, params={"paciente_id": 4}).json()[0]
    assert alta["accion"] == "alta" and alta["detalle"] == {"modo_captura": True}

    # Paciente 1 con historia: solo cambia la sección enviada; el diagnóstico del médico se queda
    sid = client.post("/captura/sesiones/1/iniciar", headers=auth).json()["sesion_id"]
    r = client.put(f"/captura/sesiones/{sid}/antecedentes", headers=auth,
                   json={"patologicos": {"cirugias": {"presente": False}}})
    h = r.json()
    assert r.status_code == 200 and h["patologicos"]["cirugias"]["presente"] is False
    assert h["diagnostico"] == "Arrugas dinámicas frontales" and h["heredofamiliares"][0]["enfermedad"] == "Diabetes"
    cambio = client.get("/bitacora", headers=auth, params={"paciente_id": 1}).json()[0]
    assert cambio["detalle"] == {"campos": ["patologicos"], "modo_captura": True}

    repetidas = [{"enfermedad": "Cáncer"}, {"enfermedad": "cáncer "}]
    assert client.put(f"/captura/sesiones/{sid}/antecedentes", headers=auth,
                      json={"heredofamiliares": repetidas}).status_code == 422
    assert client.put("/captura/sesiones/abc/antecedentes", headers=auth, json={}).status_code == 422
    assert client.put("/captura/sesiones/999-x/antecedentes", headers=auth, json={}).status_code == 422
    assert client.put(f"/captura/sesiones/{sid}/antecedentes", json={}).status_code == 401


def test_rutas_duplicadas_ya_no_existen(client, auth):
    for metodo, ruta in [("put", "/usuarios/1"), ("put", "/pacientes/1/historia-clinica"), ("get", "/pacientes/1/consultas"),
                         ("get", "/pacientes/1/sesiones-fotos"), ("get", "/fotos/1")]:
        assert getattr(client, metodo)(ruta, headers=auth, **({"json": {}} if metodo == "put" else {})).status_code in (404, 405), ruta


def test_bitacora_registra_consultas_y_cambios(client, auth):
    antes = len(client.get("/bitacora", headers=auth).json())
    assert antes == 5  # las del seed
    client.get("/pacientes/3", headers=auth)
    client.patch("/pacientes/3", headers=auth, json={"telefono": "6670000000"})
    filas = client.get("/bitacora", headers=auth, params={"paciente_id": 3}).json()
    acciones = [(f["accion"], f["tabla"]) for f in filas[:2]]
    assert ("modificacion", "pacientes") in acciones and ("consulta", "pacientes") in acciones
    assert [f for f in filas if f["detalle"] == {"campos": ["telefono"]}]  # guarda qué campo, no el valor
    assert client.get("/bitacora", headers=auth, params={"accion": "inventada"}).status_code == 422


def test_bitacora_no_repite_la_misma_consulta(client, auth):
    consultas = lambda: [f for f in client.get("/bitacora", headers=auth, params={"paciente_id": 3}).json()
                         if f["accion"] == "consulta" and f["tabla"] == "pacientes" and f["registro_id"] == 3]
    for _ in range(4):  # recargar el expediente varias veces
        client.get("/pacientes/3", headers=auth)
    assert len(consultas()) == 1
    # Otro médico sí queda anotado
    laura = client.post("/auth/login", json={"correo": "laura.mendez@skinmed.test", "contraseña": "clave1234"}).json()
    client.get("/pacientes/3", headers={"Authorization": f"Bearer {laura['access_token']}"})
    assert len(consultas()) == 2
    # Los cambios y las consultas con detalle (PDF) se anotan siempre
    client.patch("/pacientes/3", headers=auth, json={"telefono": "6670000001"})
    client.patch("/pacientes/3", headers=auth, json={"telefono": "6670000002"})
    filas = client.get("/bitacora", headers=auth, params={"paciente_id": 3}).json()
    assert len([f for f in filas if f["accion"] == "modificacion" and f["tabla"] == "pacientes"]) == 2
    client.get("/pacientes/1/historia-clinica/pdf", headers=auth)
    client.get("/pacientes/1/historia-clinica/pdf", headers=auth)
    pdfs = [f for f in client.get("/bitacora", headers=auth, params={"paciente_id": 1}).json() if f["detalle"] == {"pdf": True}]
    assert len(pdfs) == 2


def test_bitacora_nombra_solo_lo_que_cambio(client, auth):
    """La pantalla manda la historia completa; la bitácora solo debe nombrar lo que se modificó."""
    client.post("/pacientes/4/historia-clinica", headers=auth, json={
        "diagnostico": "Acné", "peso_kg": 58.5, "heredofamiliares": []})
    actual = client.get("/pacientes/4/historia-clinica", headers=auth).json()
    campos_in = set(HistoriaIn.model_fields)
    completo = {k: v for k, v in actual.items() if k in campos_in}
    client.patch("/pacientes/4/historia-clinica", headers=auth, json={**completo, "diagnostico": "Acné leve"})
    filas = client.get("/bitacora", headers=auth, params={"paciente_id": 4}).json()
    ultima = next(f for f in filas if f["accion"] == "modificacion" and f["tabla"] == "historias_clinicas")
    assert ultima["detalle"] == {"campos": ["diagnostico"]}


def test_salud(client):
    assert client.get("/salud").json() == {"estado": "ok"}


def test_historia_clinica_pdf(client, auth):
    import io

    from pypdf import PdfReader

    r = client.get("/pacientes/1/historia-clinica/pdf", headers=auth)
    assert r.status_code == 200 and r.headers["content-type"] == "application/pdf"
    assert 'filename="historia-clinica-PAC-000001.pdf"' in r.headers["content-disposition"]
    assert r.headers["cache-control"] == "private, no-store"  # datos clínicos: ni el navegador ni un proxy lo guardan
    hojas = PdfReader(io.BytesIO(r.content)).pages
    assert len(hojas) == 2
    hoja1, hoja2 = (" ".join(p.extract_text().split()) for p in hojas)
    assert "PAC-000001" in hoja1 and "María López García" in hoja1 and "Rinoplastia, 2019" in hoja1
    assert "Diabetes: tipo 2" in hoja1  # detalle del renglón, en Observaciones
    assert "Ruidos cardiacos rítmicos" in hoja2 and "Diagnóstico:" in hoja2
    assert any(f["detalle"] == {"pdf": True} for f in client.get("/bitacora", headers=auth, params={"paciente_id": 1}).json())
    # Paciente sin historia clínica
    assert client.get("/pacientes/4/historia-clinica/pdf", headers=auth).status_code == 404


# ---------- Sesiones y contraseñas ----------
def test_limite_de_intentos_de_login(client):
    malo = {"correo": "laura.mendez@skinmed.test", "contraseña": "mala"}
    for _ in range(5):
        assert client.post("/auth/login", json=malo).status_code == 401
    bien = {"correo": "laura.mendez@skinmed.test", "contraseña": "clave1234"}
    r = client.post("/auth/login", json=bien)
    assert r.status_code == 429 and r.headers["retry-after"]  # bloqueado aunque ahora sea la correcta
    assert client.post("/auth/login", json={"correo": "zaulo.alcaraz@skinmed.test", "contraseña": "clave1234"}).status_code == 200
    intentos.limpiar()  # pasan los 15 minutos
    assert client.post("/auth/login", json=bien).status_code == 200


def test_limite_de_intentos_al_salir_del_modo_captura(client, auth):
    for _ in range(5):
        assert client.post("/auth/verificar-contrasena", headers=auth, json={"contraseña": "mala"}).status_code == 403
    assert client.post("/auth/verificar-contrasena", headers=auth, json={"contraseña": "clave1234"}).status_code == 429
    sid = client.post("/captura/sesiones/1/iniciar", headers=auth).json()["sesion_id"]
    assert client.post(f"/captura/sesiones/{sid}/finalizar", headers=auth, json={"contraseña": "clave1234"}).status_code == 429


def test_cambiar_contrasena_cierra_las_otras_sesiones(client, auth):
    otro_dispositivo = {"Authorization": "Bearer " + client.post("/auth/login", json={
        "correo": "zaulo.alcaraz@skinmed.test", "contraseña": "clave1234"}).json()["access_token"]}
    r = client.patch("/usuarios/1", headers=auth, json={"contraseña": "nuevaclave1", "contraseña_actual": "clave1234"})
    assert r.status_code == 200
    nuevo = {"Authorization": f"Bearer {r.headers['x-nuevo-token']}"}
    assert client.get("/auth/me", headers=auth).status_code == 401  # el token anterior ya no vale
    assert client.get("/auth/me", headers=otro_dispositivo).status_code == 401
    assert client.get("/auth/me", headers=nuevo).status_code == 200  # este dispositivo sigue con sesión


def test_desactivar_cuenta_cierra_sus_sesiones(client):
    adm = {"Authorization": "Bearer " + client.post("/auth/login", json={
        "correo": "admin@skinmed.test", "contraseña": "clave1234"}).json()["access_token"]}
    laura = {"Authorization": "Bearer " + client.post("/auth/login", json={
        "correo": "laura.mendez@skinmed.test", "contraseña": "clave1234"}).json()["access_token"]}
    assert client.get("/auth/me", headers=laura).status_code == 200
    client.patch("/admin/usuarios/2", headers=adm, json={"activo": False})
    client.patch("/admin/usuarios/2", headers=adm, json={"activo": True})
    assert client.get("/auth/me", headers=laura).status_code == 401  # reactivarla no revive la sesión vieja


# ---------- Versiones de la historia clínica ----------
def test_versiones_de_la_historia_clinica(client, auth):
    antes = client.get("/pacientes/1/historia-clinica", headers=auth).json()
    assert len(client.get("/pacientes/1/historia-clinica/versiones", headers=auth).json()) == 1  # la del seed
    r = client.patch("/pacientes/1/historia-clinica", headers=auth, json={"diagnostico": "Arrugas dinámicas severas"})
    assert r.status_code == 200
    versiones = client.get("/pacientes/1/historia-clinica/versiones", headers=auth).json()
    assert len(versiones) == 2 and versiones[0]["campos"] == ["diagnostico"]
    assert versiones[0]["datos"]["diagnostico"] == antes["diagnostico"]  # se conserva lo que decía
    assert versiones[0]["usuario_id"] == 1 and versiones[0]["usuario_nombre"].startswith("Dr. Zaulo")
    # Guardar sin cambiar nada no crea versión
    client.patch("/pacientes/1/historia-clinica", headers=auth, json={"diagnostico": "Arrugas dinámicas severas"})
    assert len(client.get("/pacientes/1/historia-clinica/versiones", headers=auth).json()) == 2


# ---------- Vigencia de los consentimientos ----------
def test_vigencia_y_retiro_de_consentimientos(client, auth, monkeypatch):
    carta = lambda tratamiento, respuesta="acepta": client.post("/pacientes/4/consentimientos", headers=auth, json={
        "tipo": "tratamiento", "tratamiento": tratamiento, "respuesta": respuesta, "texto_carta": "Acepto",
        "firma_base64": "data:image/png;base64," + PNG})
    nota = lambda producto: client.post("/pacientes/4/notas", headers=auth, json={
        "motivo": "Aplicación", "evolucion": "Sin complicaciones",
        "procedimientos": [{"zona": "Frente", "producto": producto, "cantidad": 1, "unidad": "U"}]})

    c = carta("Toxina botulínica").json()
    assert c["vigente_hasta"]  # 365 días por defecto
    assert nota("Toxina botulínica").status_code == 201
    # El paciente retira su consentimiento: la carta anterior ya no cubre
    carta("Toxina botulínica", "rechaza")
    r = nota("Toxina botulínica")
    assert r.status_code == 409 and "retiró" in r.json()["detail"]
    carta("Toxina botulínica")
    assert nota("Toxina botulínica").status_code == 201
    # Pasado un año, la carta vence
    hoy = vigencia.ahora
    monkeypatch.setattr(vigencia, "ahora", lambda: datetime.now(timezone.utc) + timedelta(days=400))
    r = nota("Toxina botulínica")
    assert r.status_code == 409 and "venció" in r.json()["detail"]
    monkeypatch.setattr(vigencia, "ahora", hoy)  # (no monkeypatch.undo(): desharía también el almacenamiento de prueba)

    # "Otro procedimiento" solo cubre el día en que se firma
    assert carta("Otro procedimiento").json()["vigente_hasta"]
    assert nota("Otro procedimiento").status_code == 201
    monkeypatch.setattr(vigencia, "ahora", lambda: datetime.now(timezone.utc) + timedelta(days=2))
    assert nota("Otro procedimiento").status_code == 409


def test_consentimiento_sin_vencimiento(client, auth, monkeypatch):
    monkeypatch.setenv("CONSENTIMIENTO_VIGENCIA_DIAS", "0")
    r = client.post("/pacientes/4/consentimientos", headers=auth, json={
        "tipo": "tratamiento", "tratamiento": "Láser fraccionado", "respuesta": "acepta", "texto_carta": "Acepto",
        "firma_base64": "data:image/png;base64," + PNG})
    assert r.json()["vigente_hasta"] is None
    fotos = [c for c in client.get("/pacientes/1/consentimientos", headers=auth).json() if c["tipo"] == "fotografia"]
    assert fotos[0]["vigente_hasta"] is None  # solo las cartas de tratamiento vencen
