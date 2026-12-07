# Manual de usuario

**[Manual-de-usuario-SKINMED.pdf](Manual-de-usuario-SKINMED.pdf)**: guía para médicos y administrador, con capturas del sistema. Versión 1.0, diciembre de 2026, ISOFT 01.

| Archivo | Contenido |
|---|---|
| `manual-usuario.html` | Texto del manual. Se abre en el navegador para verlo o editarlo |
| `estilos.css` | Estilo del manual: los colores y fuentes de la aplicación (`front/src/styles/tokens.css`) |
| `img/` | Capturas de pantalla (pacientes ficticios de una base local con `db/seed.sql`) y logotipo |
| `generar_pdf.py` | Convierte el HTML en el PDF y llena los números de página del índice |

## Volver a generar el PDF

Después de cambiar el HTML, las capturas o el estilo, desde esta carpeta:

```bash
uv run --with playwright playwright install chromium   # solo la primera vez
uv run --with playwright --with pypdf python generar_pdf.py
```

Necesita internet para cargar las fuentes. Las capturas nuevas se toman a 1440 × 1000 px y se guardan en `img/`, siempre con datos de prueba, nunca con pacientes reales.
