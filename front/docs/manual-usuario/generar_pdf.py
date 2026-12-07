"""Genera Manual-de-usuario-SKINMED.pdf a partir de manual-usuario.html.

    uv run --with playwright --with pypdf python generar_pdf.py
    (la primera vez: uv run --with playwright playwright install chromium)

Hace dos pasadas: la primera ubica en qué página cae cada capítulo y sección, y la segunda escribe esas páginas en
el índice. Las fuentes se cargan de Google Fonts, así que necesita internet.
"""
import io
import re
from pathlib import Path

from playwright.sync_api import sync_playwright
from pypdf import PdfReader

AQUI = Path(__file__).resolve().parent
HTML = AQUI / "manual-usuario.html"
PDF = AQUI / "Manual-de-usuario-SKINMED.pdf"


def renderizar(pagina):
    pagina.emulate_media(media="print")
    pagina.evaluate("document.fonts.ready")
    return pagina.pdf(prefer_css_page_size=True, print_background=True, outline=True, tagged=True)


def main():
    with sync_playwright() as p:
        navegador = p.chromium.launch()
        pagina = navegador.new_page()
        pagina.goto(HTML.as_uri(), wait_until="networkidle")
        encabezados = pagina.evaluate("window.__encabezados")

        # Pasada 1: una marca invisible en cada encabezado (no mueve nada) para encontrarlo en el texto del PDF.
        pagina.evaluate("""() => {
            for (const h of document.querySelectorAll('.capitulo h2, .capitulo h3')) {
                h.style.position = 'relative'
                const m = document.createElement('span')
                m.className = 'marca-pagina'
                m.textContent = 'QQ' + h.id.replace(/-/g, '') + 'QQ'
                m.style.cssText = 'position:absolute;left:0;top:0;font-size:2px;color:transparent;'
                h.appendChild(m)
            }
        }""")
        lector = PdfReader(io.BytesIO(renderizar(pagina)))
        paginas = {}
        for numero, hoja in enumerate(lector.pages, start=1):
            texto = re.sub(r"\s+", "", hoja.extract_text() or "")
            for marca in re.findall(r"QQ([a-z0-9]+)QQ", texto):
                paginas.setdefault(marca, numero)
        faltan = [e["id"] for e in encabezados if e["id"].replace("-", "") not in paginas]
        if faltan:
            raise SystemExit(f"No se encontró la página de: {', '.join(faltan)}")

        # Pasada 2: sin marcas y con las páginas en el índice.
        pagina.evaluate("document.querySelectorAll('.marca-pagina').forEach((m) => m.remove())")
        pagina.evaluate(
            "(p) => window.__ponerPaginas(p)",
            {e["id"]: paginas[e["id"].replace("-", "")] for e in encabezados},
        )
        PDF.write_bytes(renderizar(pagina))
        navegador.close()
    print(f"{PDF.name}: {len(lector.pages)} páginas")


if __name__ == "__main__":
    main()
