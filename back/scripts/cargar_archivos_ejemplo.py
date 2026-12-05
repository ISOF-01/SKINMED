"""Crea las fotos y firmas de ejemplo a las que apunta db/seed.sql, para que una base local no muestre imágenes rotas.

Las imágenes son dibujos generados aquí (silueta y texto "Foto de ejemplo"), nunca fotos de personas.
Solo escribe en el almacenamiento en disco (STORAGE_DIR): se niega a correr si el backend usa el bucket
de Neon, para no mezclar archivos de ejemplo con los del equipo. Desde back/:

    python -m scripts.cargar_archivos_ejemplo
"""
import io
import re
import sys
from pathlib import Path, PurePosixPath

from PIL import Image, ImageDraw

from app import storage

SEED = Path(__file__).resolve().parent.parent / "db" / "seed.sql"
ANGULOS = {"frente": "Frente", "perfil_derecho": "Perfil derecho", "perfil_izquierdo": "Perfil izquierdo"}
# Un tono por sesión (#1, #2…) para que el antes y el después se distingan en la comparación.
TONOS = [(214, 196, 186), (196, 214, 205), (205, 200, 222)]


def rutas_del_seed(texto: str | None = None) -> list[str]:
    texto = SEED.read_text(encoding="utf-8") if texto is None else texto
    return sorted(set(re.findall(r"'((?:fotos|firmas)/[^']+\.(?:jpg|png))'", texto)))


def _foto(ruta: str) -> bytes:
    _, _, sesion, archivo = PurePosixPath(ruta).parts  # fotos/<paciente>/<sesion>/<angulo>.jpg
    angulo = PurePosixPath(archivo).stem
    img = Image.new("RGB", (600, 800), TONOS[(int(sesion) - 1) % len(TONOS)])
    d = ImageDraw.Draw(img)
    gris = (120, 120, 128)
    d.rectangle((120, 600, 480, 800), fill=gris)  # hombros
    if angulo == "frente":
        d.ellipse((190, 180, 410, 470), fill=gris)
    else:
        izquierda = angulo == "perfil_izquierdo"
        d.ellipse((200, 180, 400, 470), fill=gris)
        nariz = [(200, 310), (165, 350), (205, 360)] if izquierda else [(400, 310), (435, 350), (395, 360)]
        d.polygon(nariz, fill=gris)
    d.rectangle((250, 450, 350, 610), fill=gris)  # cuello
    # Sin acentos: la letra por defecto de Pillow no los trae.
    for i, linea in enumerate((f"Foto de ejemplo #{sesion}", ANGULOS.get(angulo, angulo))):
        d.text((300, 60 + i * 30), linea, fill=(60, 60, 70), anchor="mm", font_size=26)
    salida = io.BytesIO()
    img.save(salida, "JPEG", quality=80)
    return salida.getvalue()


def _firma() -> bytes:
    img = Image.new("RGBA", (400, 140), (255, 255, 255, 0))
    ImageDraw.Draw(img).line([(20, 100), (70, 40), (120, 105), (180, 35), (240, 95), (300, 45), (380, 80)],
                             fill=(20, 20, 30, 255), width=4, joint="curve")
    salida = io.BytesIO()
    img.save(salida, "PNG")
    return salida.getvalue()


def cargar(sobrescribir: bool = False) -> list[str]:
    """Escribe los archivos que falten y regresa sus rutas."""
    if storage.usa_bucket():
        raise RuntimeError("El backend usa el bucket de Neon: los archivos de ejemplo solo van al disco local. "
                           "Quita las variables AWS_* de tu entorno para usar STORAGE_DIR.")
    escritas = []
    for ruta in rutas_del_seed():
        if not sobrescribir and storage.leer(ruta) is not None:
            continue
        storage.guardar(ruta, _foto(ruta) if ruta.startswith("fotos/") else _firma())
        escritas.append(ruta)
    return escritas


if __name__ == "__main__":
    try:
        escritas = cargar(sobrescribir="--sobrescribir" in sys.argv)
    except RuntimeError as e:
        sys.exit(str(e))
    print(f"{len(escritas)} archivos de ejemplo en {storage.STORAGE_DIR}" if escritas
          else "Ya estaban todos los archivos de ejemplo.")
