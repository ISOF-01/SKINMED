"""PDF de una carta de consentimiento firmada: el texto, los datos y las firmas, como la carta en papel."""
import io
from datetime import datetime
from zoneinfo import ZoneInfo

from fpdf import FPDF

from app.models import Consentimiento, Paciente

ZONA = ZoneInfo("America/Mazatlan")
MESES = ("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre",
         "noviembre", "diciembre")
# Las fuentes base del PDF solo traen Latin-1 (acentos y ñ sí); lo demás se cambia por su equivalente.
EQUIVALENTES = str.maketrans({"“": '"', "”": '"', "‘": "'", "’": "'", "–": "-", "—": "-", "…": "...", "•": "-",
                              " ": " "})


def _texto(valor: str) -> str:
    return valor.translate(EQUIVALENTES).encode("latin-1", "replace").decode("latin-1")


def _fecha_larga(fecha: datetime) -> str:
    local = fecha.astimezone(ZONA)
    return f"{local.day} de {MESES[local.month - 1]} de {local.year}, {local:%H:%M} h"


class _Carta(FPDF):
    def footer(self):
        self.set_y(-12)
        self.set_font("Helvetica", size=8)
        self.set_text_color(120)
        self.cell(0, 6, _texto(f"SKINMED · Página {self.page_no()}/{{nb}}"), align="C")


def _firma(pdf: FPDF, titulo: str, nombre: str, detalle: str | None, imagen: bytes | None, x: float, ancho: float):
    y = pdf.get_y()
    if imagen:
        try:
            pdf.image(io.BytesIO(imagen), x=x + 5, y=y, h=22, w=ancho - 10, keep_aspect_ratio=True)
        except Exception:  # archivo dañado o que no es imagen: la carta se genera igual
            imagen = None
    if not imagen:
        pdf.set_xy(x, y + 8)
        pdf.set_font("Helvetica", "I", 8)
        pdf.cell(ancho, 5, "Firma no disponible", align="C")
    pdf.line(x + 5, y + 24, x + ancho - 5, y + 24)
    pdf.set_xy(x, y + 25)
    pdf.set_font("Helvetica", "B", 9)
    pdf.multi_cell(ancho, 4.5, _texto(nombre), align="C")
    pdf.set_x(x)
    pdf.set_font("Helvetica", size=8)
    pdf.multi_cell(ancho, 4, _texto(titulo + (f"\n{detalle}" if detalle else "")), align="C")


def carta_pdf(c: Consentimiento, paciente: Paciente, firmas: dict[str, bytes | None]) -> bytes:
    """`firmas`: 'paciente', 'testigo1', 'testigo2' -> PNG (o None si el archivo no está)."""
    pdf = _Carta(format="Letter")
    pdf.set_margins(20, 18, 20)
    pdf.set_auto_page_break(True, margin=18)
    pdf.alias_nb_pages()
    pdf.add_page()

    titulo = ("Autorización para la toma de fotografías clínicas" if c.tipo == "fotografia"
              else f"Carta de consentimiento informado: {c.tratamiento}")
    pdf.set_font("Helvetica", "B", 14)
    pdf.multi_cell(0, 7, _texto(titulo), align="C")
    pdf.ln(2)
    pdf.set_font("Helvetica", size=9)
    pdf.set_text_color(90)
    lugar = f"{c.lugar}, " if c.lugar else ""
    pdf.multi_cell(0, 5, _texto(f"{lugar}{_fecha_larga(c.fecha_firma)}"), align="C")
    pdf.set_text_color(0)
    pdf.ln(4)

    pdf.set_font("Helvetica", size=10)
    datos = [("Paciente", f"{paciente.nombre} {paciente.apellidos}"), ("Expediente", paciente.folio),
             ("Médico", c.medico_nombre + (f" · Céd. {c.medico_cedula}" if c.medico_cedula else ""))]
    if c.tipo == "fotografia":
        datos.append(("Respuesta", {"acepta": "Sí autoriza", "rechaza": "No autoriza"}.get(c.respuesta or "", "Sin respuesta")))
    for etiqueta, valor in datos:
        pdf.set_font("Helvetica", "B", 10)
        pdf.cell(28, 6, _texto(f"{etiqueta}:"))
        pdf.set_font("Helvetica", size=10)
        pdf.multi_cell(0, 6, _texto(valor), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(4)

    pdf.set_font("Helvetica", size=10.5)
    pdf.multi_cell(0, 5.5, _texto(c.texto_carta), align="J")
    pdf.ln(8)

    firmantes = [("Paciente", f"{paciente.nombre} {paciente.apellidos}", None, firmas.get("paciente")),
                 ("Médico tratante", c.medico_nombre, f"Céd. prof. {c.medico_cedula}" if c.medico_cedula else None, None)]
    for n in (1, 2):
        nombre = getattr(c, f"testigo{n}_nombre")
        if nombre:
            firmantes.append((f"Testigo {n}", nombre, None, firmas.get(f"testigo{n}")))

    ancho = (pdf.w - pdf.l_margin - pdf.r_margin) / 2
    for i in range(0, len(firmantes), 2):
        if pdf.get_y() > pdf.h - 60:
            pdf.add_page()
        y = pdf.get_y()
        alto = y
        for j, (titulo_f, nombre, detalle, imagen) in enumerate(firmantes[i:i + 2]):
            pdf.set_xy(pdf.l_margin + j * ancho, y)
            if titulo_f == "Médico tratante":
                # El médico no firma en la tablet: queda el espacio para su firma autógrafa.
                pdf.line(pdf.l_margin + j * ancho + 5, y + 24, pdf.l_margin + (j + 1) * ancho - 5, y + 24)
                pdf.set_xy(pdf.l_margin + j * ancho, y + 25)
                pdf.set_font("Helvetica", "B", 9)
                pdf.multi_cell(ancho, 4.5, _texto(nombre), align="C")
                pdf.set_x(pdf.l_margin + j * ancho)
                pdf.set_font("Helvetica", size=8)
                pdf.multi_cell(ancho, 4, _texto(titulo_f + (f"\n{detalle}" if detalle else "")), align="C")
            else:
                _firma(pdf, titulo_f, nombre, detalle, imagen, pdf.l_margin + j * ancho, ancho)
            alto = max(alto, pdf.get_y())
        pdf.set_y(alto + 8)
    return bytes(pdf.output())
