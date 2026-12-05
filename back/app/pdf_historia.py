"""Historia clínica en PDF con el formato en papel validado ("HISTORIA CLÍNICA - HOJA 1/2").

Las plantillas (app/recursos/historia_hoja1.pdf y historia_hoja2.pdf) son las hojas originales con los campos
vacíos, convertidas tal cual desde el .docx (única corrección: el segundo recuadro de presión arterial dice
"Brazo Izquierdo"). Aquí solo se escriben los datos encima, en las coordenadas de cada campo de la hoja
(en puntos, desde la esquina superior izquierda de una hoja carta de 612 × 792), y se unen con pypdf.
"""
import io
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from fpdf import FPDF
from pypdf import PdfReader, PdfWriter

from app.models import HistoriaClinica, Paciente

RECURSOS = Path(__file__).resolve().parent / "recursos"
PLANTILLAS = (RECURSOS / "historia_hoja1.pdf", RECURSOS / "historia_hoja2.pdf")
ZONA = ZoneInfo("America/Mazatlan")
TINTA = (25, 35, 45)  # casi negro, como pluma

SEXO = {"F": "Femenino", "M": "Masculino", "O": "Otro"}

# ---------- Coordenadas de la hoja 1 ----------
# Renglones de las tablas: el centro del texto de cada renglón (los renglones miden ~11.9 pt).
HEREDO_Y0, PAT_Y0, PASO = 324.0, 533.5, 11.9
HEREDO_RENGLONES = [
    "Diabetes", "Hipertensión arterial", "Cardiopatías", "Neoplasias", "Epilepsia", "Malformaciones",
    "SIDA", "Enfermedades renales", "Hepatitis", "Artritis", "Otra", "Aparentemente sano",
]
HEREDO_X = {  # centro de cada columna de familiar
    "madre": 164.3, "abuela_materna": 191.3, "abuelo_materno": 220.0, "otros_maternos": 247.0,
    "padre": 282.5, "abuela_paterna": 309.5, "abuelo_paterno": 338.0, "otros_paternos": 365.0, "hermanos": 399.0,
}
# Tabla de patológicos: (clave, columna) en el orden de los renglones del papel.
PAT_IZQ = ["varicela", "rubeola", "sarampion", "parotiditis", "tosferina", "escarlatina", "parasitosis", "hepatitis",
           "sida", "asma", "disfunciones_endocrinas", "hipertension", "cancer"]
PAT_DER = ["ets", "epilepsia", "amigdalitis", "tuberculosis", "fiebre_reumatica", "diabetes", "cardiovasculares",
           "artritis", "traumatismos", "cirugias", "transfusiones", "alergias"]
PAT_COLS = {"izq": (163.0, 190.5, 208.0, 92.0), "der": (449.0, 476.5, 494.0, 92.0)}  # No, Sí, inicio y ancho de Fechas
# No patológicos: centro de las casillas Sí y No, inicio y ancho del renglón "Especifique".
NOPAT = {
    "alcoholismo": (50.5, 77.0, 88.0, 80.0),
    "tabaquismo": (201.0, 227.0, 233.0, 82.0),
    "drogas": (342.0, 368.5, 375.0, 80.0),
}
NOPAT_Y, ESPECIFIQUE_Y = 734.0, 739.5
OTROS = (470.0, 115.0)


def _fecha(d: date | datetime | str | None) -> str:
    if not d:
        return ""
    if isinstance(d, str):
        d = date.fromisoformat(d[:10])
    if isinstance(d, datetime):
        d = d.astimezone(ZONA).date()
    return d.strftime("%d/%m/%Y")


def _edad(nacimiento: date | None, hoy: date) -> str:
    if not nacimiento:
        return ""
    años = hoy.year - nacimiento.year - ((hoy.month, hoy.day) < (nacimiento.month, nacimiento.day))
    return f"{años} años"


def _num(v, unidad: str = "", decimales: int | None = None) -> str:
    """Número sin ceros de más (la base regresa Decimal: 62.50 -> 62.5)."""
    if v is None:
        return ""
    texto = f"{float(v):.{decimales}f}" if decimales is not None else f"{float(v):g}"
    return f"{texto} {unidad}".strip()


class _Hoja(FPDF):
    def __init__(self):
        super().__init__(unit="pt", format="letter")
        self.set_auto_page_break(False)
        self.set_margins(0, 0, 0)
        self.add_font("Carlito", "", str(RECURSOS / "fuentes" / "Carlito-Regular.ttf"))
        self.add_font("Carlito", "B", str(RECURSOS / "fuentes" / "Carlito-Bold.ttf"))
        self.set_text_color(*TINTA)

    def _ajustar(self, texto: str, ancho: float, tam: float, minimo: float, estilo: str = "") -> tuple[str, float]:
        """Reduce la letra hasta que quepa; si ni así, corta con '…'."""
        while tam > minimo:
            self.set_font("Carlito", estilo, tam)
            if self.get_string_width(texto) <= ancho:
                return texto, tam
            tam -= 0.5
        self.set_font("Carlito", estilo, minimo)
        while texto and self.get_string_width(texto + "…") > ancho:
            texto = texto[:-1]
        return (texto.rstrip() + "…") if texto else "", minimo

    def campo(self, x: float, base: float, texto: str | None, ancho: float, tam: float = 9.5, minimo: float = 6.5,
              centrado: bool = False, estilo: str = "") -> None:
        """Texto de un renglón; `base` es la línea base del texto."""
        if not texto:
            return
        texto, tam = self._ajustar(" ".join(str(texto).split()), ancho, tam, minimo, estilo)
        if centrado:
            x -= self.get_string_width(texto) / 2
        self.text(x, base, texto)

    def marca(self, x: float, centro_y: float, tam: float = 8.5) -> None:
        """Una 'X' centrada en (x, centro_y), como se marca a mano una casilla."""
        self.set_font("Carlito", "B", tam)
        self.text(x - self.get_string_width("X") / 2, centro_y + tam * 0.33, "X")

    def parrafo(self, x: float, bases: list[float], ancho: float, texto: str | None, tam: float = 8.5,
                minimo: float = 6.5) -> None:
        """Reparte el texto en los renglones punteados (`bases`); achica la letra si no cabe."""
        if not texto or not texto.strip():
            return
        while True:
            self.set_font("Carlito", "", tam)
            lineas = self._partir(texto, ancho)
            if len(lineas) <= len(bases) or tam <= minimo:
                break
            tam -= 0.5
        if len(lineas) > len(bases):
            lineas = lineas[: len(bases)]
            ultima = lineas[-1]
            while ultima and self.get_string_width(ultima + "…") > ancho:
                ultima = ultima[:-1]
            lineas[-1] = ultima.rstrip() + "…"
        for base, linea in zip(bases, lineas):
            self.text(x, base, linea)

    def _partir(self, texto: str, ancho: float) -> list[str]:
        lineas: list[str] = []
        for parrafo in texto.splitlines() or [""]:
            actual = ""
            for palabra in parrafo.split():
                prueba = f"{actual} {palabra}".strip()
                if self.get_string_width(prueba) <= ancho or not actual:
                    actual = prueba
                else:
                    lineas.append(actual)
                    actual = palabra
            if actual:
                lineas.append(actual)
        return lineas


def _hoja1(pdf: _Hoja, h: HistoriaClinica, p: Paciente, cedula: str | None, hoy: date) -> None:
    pdf.add_page()
    # Encabezado: cédula, fecha de elaboración y número de expediente
    pdf.campo(539, 104.5, cedula, 118, tam=9, centrado=True, estilo="B")
    dia = h.fecha.astimezone(ZONA).date() if h.fecha else hoy
    for x, parte in ((506.5, f"{dia.day:02d}"), (535.5, f"{dia.month:02d}"), (567.0, str(dia.year))):
        pdf.campo(x, 127, parte, 26, tam=10.5, centrado=True)
    pdf.campo(539, 166, p.folio, 100, tam=12, centrado=True, estilo="B")

    # Datos del paciente (inicio de cada renglón punteado y su ancho)
    nombre = f"{p.nombre} {p.apellidos}".strip()
    for x, base, ancho, texto in (
        (92, 151.5, 150, nombre),
        (305, 151, 160, SEXO.get(p.sexo or "", "")),
        (92, 174, 150, p.domicilio),
        (375, 173.5, 90, p.lugar_nacimiento),
        (92, 196.5, 150, p.entidad),
        (380, 196, 85, _fecha(p.fecha_nacimiento)),
        (102, 222, 140, p.ocupacion),
        (329, 221.5, 136, p.estado_civil),
        (104, 244.5, 138, p.escolaridad),
        (306, 246, 159, _edad(p.fecha_nacimiento, hoy)),
    ):
        pdf.campo(x, base + 3, texto, ancho)  # sobre el renglón punteado, a la altura de la etiqueta

    # Antecedentes familiares y hereditarios: una X por familiar
    detalles = []
    for h_ in h.heredofamiliares or []:
        enfermedad = h_.get("enfermedad", "")
        fila = next((i for i, r in enumerate(HEREDO_RENGLONES) if r.lower() == enfermedad.strip().lower()), None)
        if fila is not None:
            for f in h_.get("familiares") or []:
                if f in HEREDO_X:
                    pdf.marca(HEREDO_X[f], HEREDO_Y0 + fila * PASO)
        if h_.get("parentesco"):
            detalles.append(f"{enfermedad}: {h_['parentesco']}")
        elif fila is None and h_.get("presente"):
            detalles.append(enfermedad)  # enfermedades sin renglón en el papel
    observaciones = "\n".join([*detalles, h.antecedentes_heredofamiliares or ""]).strip()
    pdf.parrafo(434, [332.5 + i * 13.45 for i in range(10)], 138, observaciones, tam=8)

    # Antecedentes personales patológicos: X en No o Sí y la fecha o el detalle
    pat = h.patologicos or {}
    alergias = (p.alergias or "").strip()
    for lado, claves in (("izq", PAT_IZQ), ("der", PAT_DER)):
        x_no, x_si, x_fecha, ancho = PAT_COLS[lado]
        for i, clave in enumerate(claves):
            y = PAT_Y0 + i * PASO
            if clave == "alergias":
                presente, detalle = (bool(alergias) or None), alergias
            else:
                a = pat.get(clave) or {}
                presente, detalle = a.get("presente"), a.get("detalle")
            if presente is True:
                pdf.marca(x_si, y)
            elif presente is False:
                pdf.marca(x_no, y)
            pdf.campo(x_fecha, y + 2.8, detalle if presente else None, ancho, tam=8, minimo=6)

    # Antecedentes personales "no" patológicos
    nopat = h.no_patologicos or {}
    for clave, (x_si, x_no, x_esp, ancho) in NOPAT.items():
        a = nopat.get(clave) or {}
        if a.get("presente") is True:
            pdf.marca(x_si, NOPAT_Y, tam=8)
        elif a.get("presente") is False:
            pdf.marca(x_no, NOPAT_Y, tam=8)
        detalle = a.get("detalle") if a.get("presente") else None
        if clave == "drogas" and a.get("presente") and (a.get("fecha_inicio") or a.get("fecha_fin")):
            periodo = f"{_fecha(a.get('fecha_inicio')) or '?'}–{_fecha(a.get('fecha_fin')) or 'a la fecha'}"
            detalle = f"{detalle}, {periodo}" if detalle else periodo
        pdf.campo(x_esp, ESPECIFIQUE_Y, detalle, ancho, tam=8, minimo=5.5)
    otros = []
    for clave, etiqueta in (("otros", ""), ("actividad_fisica", "Actividad física"), ("exposicion_solar", "Exposición solar")):
        a = nopat.get(clave) or {}
        if a.get("presente"):
            texto = a.get("detalle") or "Sí"
            otros.append(f"{etiqueta}: {texto}" if etiqueta else texto)
    pdf.campo(OTROS[0], ESPECIFIQUE_Y, "; ".join(otros), OTROS[1], tam=8, minimo=5.5)


def _hoja2(pdf: _Hoja, h: HistoriaClinica, p: Paciente, medico_nombre: str, cedula: str | None, imc: float | None) -> None:
    pdf.add_page()
    # Exploración física: inicio del renglón punteado de cada recuadro
    for x, base, ancho, texto in (
        (50, 107, 100, h.presion_arterial_derecha or h.presion_arterial),
        (175, 109, 110, h.presion_arterial_izquierda),
        (313, 108.5, 110, _num(h.frecuencia_cardiaca, "lpm")),
        (460, 109, 110, _num(h.frecuencia_respiratoria, "rpm")),
        (57, 158, 95, _num(h.temperatura_c, "°C")),
        (182, 160.5, 110, _num(imc, decimales=1)),
        (320, 160, 110, _num(h.peso_kg, "kg")),
        (462, 161, 110, p.grupo_sanguineo),
    ):
        pdf.campo(x, base, texto, ancho, tam=10)

    # Observaciones por sistema (cuatro renglones por columna)
    sis = h.exploracion_sistemas or {}
    for x, clave in ((32, "circulatorio"), (146, "nervioso"), (258, "respiratorio"), (370, "digestivo"), (483, "oseo")):
        pdf.parrafo(x, [543.5, 557, 570.5, 584], 95, sis.get(clave), tam=7.5, minimo=5.5)

    # Diagnóstico y tratamiento
    partes = [
        f"Diagnóstico: {h.diagnostico}" if h.diagnostico else "",
        f"Tratamiento: {h.plan_tratamiento}" if h.plan_tratamiento else "",
        f"Pronóstico: {h.pronostico.capitalize()}" if h.pronostico else "",
    ]
    pdf.parrafo(42, [658.5 + i * 12.6 for i in range(8)], 308, "\n".join(x for x in partes if x), tam=8.5, minimo=6)

    # Médico responsable
    pdf.campo(484, 736, medico_nombre.upper(), 165, tam=9, centrado=True, estilo="B")
    if cedula:
        pdf.campo(484, 750, f"C.F. {cedula}", 165, tam=9, centrado=True, estilo="B")


def historia_pdf(h: HistoriaClinica, p: Paciente, imc: float | None, hoy: date | None = None) -> bytes:
    """Las dos hojas del formato en papel llenas con la historia clínica `h` del paciente `p`."""
    hoy = hoy or datetime.now(ZONA).date()
    medico = h.medico
    pdf = _Hoja()
    _hoja1(pdf, h, p, medico.cedula_profesional, hoy)
    _hoja2(pdf, h, p, medico.nombre, medico.cedula_profesional, imc)
    capas = PdfReader(io.BytesIO(bytes(pdf.output())))

    salida = PdfWriter()
    for plantilla, capa in zip(PLANTILLAS, capas.pages):
        hoja = salida.add_page(PdfReader(plantilla).pages[0])  # primero en el writer (pypdf ≥ 7)
        hoja.merge_page(capa)
    salida.add_metadata({"/Title": f"Historia clínica · {p.folio}", "/Author": "SKINMED"})
    buffer = io.BytesIO()
    salida.write(buffer)
    return buffer.getvalue()
