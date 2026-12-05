"""PDF de una carta de consentimiento firmada, con el formato de la carta en papel del consultorio
("solo consentimiento informado-imprimir.docx"): logo, título, texto y, al final, las firmas del
paciente y los testigos, la del médico y el lugar y la fecha."""
import io
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from fpdf import FPDF

from app.models import Consentimiento, Paciente

ZONA = ZoneInfo("America/Mazatlan")
LOGO = Path(__file__).resolve().parent / "recursos" / "logo_skinmed.png"
# Primer renglón del texto que guarda la pantalla de firma (front: cartas.ts, ENCABEZADO_CARTA).
TITULO_PLANTILLA = "Carta de Consentimiento Informado atención y procedimientos médicos"
MESES = ("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre",
         "noviembre", "diciembre")
# Las fuentes base del PDF solo traen Latin-1 (acentos y ñ sí); lo demás se cambia por su equivalente.
EQUIVALENTES = str.maketrans({"“": '"', "”": '"', "‘": "'", "’": "'", "–": "-", "—": "-", "…": "...", "•": "-",
                              " ": " "})
ALTO_FIRMA = 30  # mm de cada bloque de firma, del espacio para el trazo a la etiqueta


def _texto(valor: str) -> str:
    return valor.translate(EQUIVALENTES).encode("latin-1", "replace").decode("latin-1")


def _fecha(fecha: datetime) -> str:
    local = fecha.astimezone(ZONA)
    return f"{local.day} de {MESES[local.month - 1]} de {local.year}"


class _Carta(FPDF):
    def header(self):
        if LOGO.exists():
            self.image(str(LOGO), x=(self.w - 62) / 2, y=10, w=62)
        self.set_y(30)

    def footer(self):
        self.set_y(-12)
        self.set_font("Helvetica", size=8)
        self.set_text_color(120)
        self.cell(0, 6, _texto(f"Página {self.page_no()} de {{nb}}"), align="C")
        self.set_text_color(0)


def _cuerpo(pdf: FPDF, c: Consentimiento) -> None:
    renglones = [r for r in c.texto_carta.split("\n") if r.strip()]
    if renglones and renglones[0].strip() == TITULO_PLANTILLA:
        # Carta del consultorio: título, subtítulo y el párrafo de la ley en negritas, como en papel.
        pdf.set_font("Helvetica", "B", 12.5)
        pdf.multi_cell(0, 6, _texto(renglones[0]), align="C", new_x="LMARGIN", new_y="NEXT")
        pdf.ln(4)
        resto = renglones[1:]
        if resto:
            pdf.set_font("Helvetica", "B", 9.5)
            pdf.multi_cell(0, 5, _texto(resto.pop(0)), align="C", new_x="LMARGIN", new_y="NEXT")
        if resto:
            pdf.multi_cell(0, 5, _texto(resto.pop(0)), align="J", new_x="LMARGIN", new_y="NEXT")
            pdf.ln(3)
        # El nombre y la cédula del médico van en su bloque de firma, no se repiten en el texto.
        resto = [r for r in resto if not r.startswith("Médico: ")]
    else:
        titulo = {"fotografia": "Autorización para la toma de fotografías clínicas",
                  "ficha": "Declaración de veracidad de la ficha del paciente"}.get(
            c.tipo, f"Carta de consentimiento informado: {c.tratamiento or 'tratamiento'}")
        pdf.set_font("Helvetica", "B", 12.5)
        pdf.multi_cell(0, 6, _texto(titulo), align="C", new_x="LMARGIN", new_y="NEXT")
        pdf.ln(4)
        resto = renglones
    pdf.set_font("Helvetica", size=9.5)
    for renglon in resto:
        pdf.multi_cell(0, 5, _texto(renglon), align="J", new_x="LMARGIN", new_y="NEXT")
        pdf.ln(1.5)
    if c.tipo == "fotografia":
        respuesta = {"acepta": "Sí autorizo que se tomen fotografías de la zona tratada.",
                     "rechaza": "No autorizo que se tomen fotografías de la zona tratada."}
        pdf.ln(2)
        pdf.set_font("Helvetica", "B", 9.5)
        pdf.multi_cell(0, 5, _texto("Respuesta del paciente: " + respuesta.get(c.respuesta or "", "sin respuesta.")),
                       new_x="LMARGIN", new_y="NEXT")


def _bloque_firma(pdf: FPDF, x: float, y: float, ancho: float, etiqueta: str, renglones: list[str],
                  imagen: bytes | None, con_trazo: bool) -> None:
    """Espacio de firma, nombre sobre la línea y la etiqueta de la plantilla debajo."""
    linea = y + ALTO_FIRMA - 8
    if con_trazo:
        dibujada = False
        if imagen:
            try:
                pdf.image(io.BytesIO(imagen), x=x + 10, y=y, h=14, w=ancho - 20, keep_aspect_ratio=True)
                dibujada = True
            except Exception:  # archivo dañado o que no es imagen: la carta se genera igual
                pass
        if not dibujada:
            pdf.set_xy(x, y + 5)
            pdf.set_font("Helvetica", "I", 8)
            pdf.cell(ancho, 5, "Firma no disponible", align="C")
    pdf.set_font("Times", size=10)
    alto_renglon = 4.2
    pdf.set_xy(x, linea - alto_renglon * len(renglones) - 0.5)
    for r in renglones:
        pdf.set_x(x)
        pdf.cell(ancho, alto_renglon, _texto(r), align="C", new_x="LMARGIN", new_y="NEXT")
    pdf.line(x + 5, linea, x + ancho - 5, linea)
    pdf.set_xy(x, linea + 0.8)
    pdf.set_font("Times", size=10)
    pdf.cell(ancho, 5, etiqueta, align="C")


def _lugar_fecha(pdf: FPDF, x: float, y: float, ancho: float, c: Consentimiento) -> None:
    pdf.set_font("Times", size=10.5)
    for i, (etiqueta, valor) in enumerate((("Lugar", c.lugar), ("Fecha", _fecha(c.fecha_firma)))):
        pdf.set_xy(x + 12, y + 8 + i * 9)
        pdf.cell(ancho - 24, 5, _texto(f"{etiqueta}: {valor or '__________________'}"))


def carta_pdf(c: Consentimiento, paciente: Paciente, firmas: dict[str, bytes | None]) -> bytes:
    """`firmas`: 'paciente', 'testigo1', 'testigo2' -> PNG (o None si el archivo no está)."""
    pdf = _Carta(format="Letter")
    pdf.set_margins(25, 18, 25)
    pdf.set_auto_page_break(True, margin=18)
    pdf.alias_nb_pages()
    pdf.add_page()

    _cuerpo(pdf, c)

    # Firmas: paciente y testigos de dos en dos; al final, el médico junto al lugar y la fecha.
    nombre_paciente = f"{paciente.nombre} {paciente.apellidos}"
    firmantes = [("NOMBRE Y FIRMA DEL PACIENTE", [nombre_paciente], firmas.get("paciente"), True)]
    for n in (1, 2):
        nombre = getattr(c, f"testigo{n}_nombre")
        if nombre:
            firmantes.append(("NOMBRE Y FIRMA DEL TESTIGO", [nombre], firmas.get(f"testigo{n}"), True))
    medico = [c.medico_nombre] + ([f"Ced. Prof. {c.medico_cedula}"] if c.medico_cedula else [])
    # El médico no firma en la tablet: queda la línea para su firma autógrafa.
    filas = [firmantes[i:i + 2] for i in range(0, len(firmantes), 2)]
    filas.append([("NOMBRE Y FIRMA DEL MEDICO", medico, None, False), None])

    ancho = (pdf.w - pdf.l_margin - pdf.r_margin) / 2
    pdf.ln(10)
    for fila in filas:
        if pdf.get_y() + ALTO_FIRMA > pdf.h - pdf.b_margin:
            pdf.add_page()
        y = pdf.get_y()
        for j, celda in enumerate(fila):
            x = pdf.l_margin + j * ancho
            if celda is None:
                _lugar_fecha(pdf, x, y, ancho, c)
            else:
                _bloque_firma(pdf, x, y, ancho, *celda)
        pdf.set_xy(pdf.l_margin, y + ALTO_FIRMA + 6)
    return bytes(pdf.output())
