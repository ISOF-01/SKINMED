"""Completa los datos de la mitad de los pacientes de prueba (la otra mitad queda por capturar en la tablet).

    uv run python -m scripts.datos_de_prueba            # solo muestra qué haría
    uv run python -m scripts.datos_de_prueba --aplicar  # lo guarda

Toma los pacientes activos en orden de folio y completa la primera mitad:
- Datos generales que falten (estado civil, escolaridad, lugar de nacimiento, entidad, grupo sanguíneo,
  contacto de emergencia, ocupación, domicilio).
- Historia clínica con el formato en papel (antecedentes, exploración, sistemas, diagnóstico). Si ya tiene
  historia, solo llena las secciones vacías.
Nunca sobrescribe un dato capturado. Los datos son ficticios (pacientes de prueba). Usa DATABASE_URL.
"""
import argparse
import math

from sqlalchemy import select

from app.database import SessionLocal
from app.models import HistoriaClinica, Paciente, Usuario
from app.utils import registrar

GENERALES = [
    {"estado_civil": "Casada(o)", "escolaridad": "Licenciatura", "lugar_nacimiento": "Los Mochis", "entidad": "Sinaloa",
     "grupo_sanguineo": "O+", "contacto_emergencia": "Laura Soto · 668 111 2233", "ocupacion": "Docente",
     "domicilio": "Col. Jiquilpan, Los Mochis"},
    {"estado_civil": "Soltera(o)", "escolaridad": "Preparatoria", "lugar_nacimiento": "Guasave", "entidad": "Sinaloa",
     "grupo_sanguineo": "A+", "contacto_emergencia": "Ramón Félix · 668 222 3344", "ocupacion": "Comerciante",
     "domicilio": "Col. Centro, Los Mochis"},
    {"estado_civil": "Unión libre", "escolaridad": "Posgrado", "lugar_nacimiento": "Hermosillo", "entidad": "Sonora",
     "grupo_sanguineo": "B+", "contacto_emergencia": "Sofía Ruiz · 668 333 4455", "ocupacion": "Arquitecta(o)",
     "domicilio": "Fracc. Las Fuentes, Los Mochis"},
]

NO = {"presente": False, "detalle": None}

HISTORIAS = [
    {
        "heredofamiliares": [
            {"enfermedad": "Diabetes", "presente": True, "familiares": ["madre", "abuelo_paterno"], "parentesco": "tipo 2"},
            {"enfermedad": "Hipertensión arterial", "presente": True, "familiares": ["padre"], "parentesco": None},
        ],
        "patologicos": {"varicela": {"presente": True, "detalle": "Infancia"}, "asma": NO, "hepatitis": NO, "diabetes": NO,
                        "hipertension": NO, "cirugias": {"presente": True, "detalle": "Apendicectomía, 2010"},
                        "transfusiones": NO, "traumatismos": NO, "medicamentos_actuales": NO, "queloides": NO},
        "no_patologicos": {"alcoholismo": {"presente": True, "detalle": "Social, 1 a 2 veces al mes"}, "tabaquismo": NO,
                           "drogas": {**NO, "fecha_inicio": None, "fecha_fin": None},
                           "actividad_fisica": {"presente": True, "detalle": "Camina 3 veces por semana"}},
        "exploracion_sistemas": {"circulatorio": "Ruidos cardiacos rítmicos, sin soplos", "nervioso": "Consciente y orientada(o)",
                                 "respiratorio": "Campos pulmonares bien ventilados", "digestivo": "Abdomen blando, sin dolor",
                                 "oseo": "Sin alteraciones"},
        "presion_arterial_derecha": "118/76", "presion_arterial_izquierda": "116/75", "frecuencia_cardiaca": 72,
        "frecuencia_respiratoria": 16, "temperatura_c": 36.5, "peso_kg": 64.0, "talla_cm": 164.0,
        "padecimiento_actual": "Líneas de expresión en frente y entrecejo", "fototipo": "III", "tipo_piel": "mixta",
        "diagnostico": "Arrugas dinámicas frontales y glabelares", "plan_tratamiento": "Toxina botulínica, revaloración en 15 días",
        "pronostico": "bueno",
    },
    {
        "heredofamiliares": [
            {"enfermedad": "Cardiopatías", "presente": True, "familiares": ["abuelo_materno"], "parentesco": None},
            {"enfermedad": "Neoplasias", "presente": True, "familiares": ["abuela_paterna"], "parentesco": "Cáncer de mama"},
        ],
        "patologicos": {"varicela": {"presente": True, "detalle": "1998"}, "sarampion": NO, "asma": NO, "diabetes": NO,
                        "hipertension": NO, "amigdalitis": {"presente": True, "detalle": "Infancia, frecuente"},
                        "cirugias": NO, "transfusiones": NO, "medicamentos_actuales": NO,
                        "queloides": {"presente": True, "detalle": "Cicatriz de vacuna en hombro"}},
        "no_patologicos": {"alcoholismo": NO, "tabaquismo": {"presente": True, "detalle": "5 cigarros al día desde 2015"},
                           "drogas": {**NO, "fecha_inicio": None, "fecha_fin": None},
                           "exposicion_solar": {"presente": True, "detalle": "Trabajo al aire libre"}},
        "exploracion_sistemas": {"circulatorio": "Sin alteraciones", "nervioso": "Sin focalización",
                                 "respiratorio": "Murmullo vesicular normal", "digestivo": "Sin alteraciones",
                                 "oseo": "Sin alteraciones"},
        "presion_arterial_derecha": "124/80", "presion_arterial_izquierda": "122/80", "frecuencia_cardiaca": 78,
        "frecuencia_respiratoria": 17, "temperatura_c": 36.7, "peso_kg": 78.0, "talla_cm": 172.0,
        "padecimiento_actual": "Manchas oscuras en mejillas", "fototipo": "IV", "tipo_piel": "grasa",
        "diagnostico": "Melasma malar", "plan_tratamiento": "Peeling químico y protector solar FPS 50", "pronostico": "reservado",
    },
    {
        "heredofamiliares": [
            {"enfermedad": "Aparentemente sano", "presente": True, "familiares": ["madre", "padre", "hermanos"], "parentesco": None},
        ],
        "patologicos": {"varicela": NO, "rubeola": NO, "asma": {"presente": True, "detalle": "Desde la infancia, controlada"},
                        "diabetes": NO, "hipertension": NO, "cirugias": NO, "transfusiones": NO,
                        "medicamentos_actuales": {"presente": True, "detalle": "Salbutamol en caso necesario"}, "queloides": NO},
        "no_patologicos": {"alcoholismo": NO, "tabaquismo": NO, "drogas": {**NO, "fecha_inicio": None, "fecha_fin": None},
                           "otros": {"presente": True, "detalle": "Consumo de café, 3 tazas al día"}},
        "exploracion_sistemas": {"circulatorio": "Ruidos cardiacos rítmicos", "nervioso": "Sin alteraciones",
                                 "respiratorio": "Sin sibilancias al momento", "digestivo": "Sin alteraciones",
                                 "oseo": "Sin alteraciones"},
        "presion_arterial_derecha": "105/68", "presion_arterial_izquierda": "106/70", "frecuencia_cardiaca": 70,
        "frecuencia_respiratoria": 15, "temperatura_c": 36.4, "peso_kg": 56.0, "talla_cm": 160.0,
        "padecimiento_actual": "Pérdida de volumen en labios", "fototipo": "II", "tipo_piel": "seca",
        "diagnostico": "Hipotrofia labial", "plan_tratamiento": "Ácido hialurónico en labios", "pronostico": "bueno",
    },
]


def completar(db, aplicar: bool) -> None:
    pacientes = db.scalars(select(Paciente).where(Paciente.activo).order_by(Paciente.id)).all()
    mitad = math.ceil(len(pacientes) / 2)
    medico = db.scalar(select(Usuario).where(Usuario.activo, Usuario.rol == "medico").order_by(Usuario.id)) \
        or db.scalar(select(Usuario).where(Usuario.activo).order_by(Usuario.id))
    print(f"{len(pacientes)} pacientes activos: se completan {mitad}; quedan {len(pacientes) - mitad} por capturar en la tablet.")
    for i, p in enumerate(pacientes[:mitad]):
        generales = {k: v for k, v in GENERALES[i % len(GENERALES)].items() if getattr(p, k) in (None, "")}
        historia = db.scalar(select(HistoriaClinica).where(HistoriaClinica.paciente_id == p.id))
        plantilla = dict(HISTORIAS[i % len(HISTORIAS)])
        if p.sexo == "F":
            plantilla["gineco_obstetricos"] = {"fum": None, "embarazo_actual": False, "lactancia": False, "gestas": 1,
                                               "partos": 1, "cesareas": 0, "abortos": 0, "metodo_anticonceptivo": None}
        secciones = {k: v for k, v in plantilla.items() if historia is None or getattr(historia, k) in (None, "", [], {})}
        accion = "crea la historia" if historia is None else (f"llena {len(secciones)} secciones vacías" if secciones else "historia completa")
        print(f"  {p.folio} {p.nombre} {p.apellidos}: {len(generales)} datos generales, {accion}")
        if not aplicar:
            continue
        for k, v in generales.items():
            setattr(p, k, v)
        if historia is None:
            historia = HistoriaClinica(paciente_id=p.id, medico_id=medico.id, **secciones)
            db.add(historia)
            db.flush()
            registrar(db, medico, "alta", "historias_clinicas", historia.id, p.id, {"datos_de_prueba": True})
        elif secciones:
            for k, v in secciones.items():
                setattr(historia, k, v)
            registrar(db, medico, "modificacion", "historias_clinicas", historia.id, p.id,
                      {"campos": list(secciones), "datos_de_prueba": True})
    if aplicar:
        db.commit()
        print("Guardado.")
    else:
        print("Nada se guardó. Para guardarlo: --aplicar")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--aplicar", action="store_true", help="Guarda los cambios (sin esto solo los muestra)")
    args = p.parse_args()
    with SessionLocal() as db:
        completar(db, args.aplicar)


if __name__ == "__main__":
    main()
