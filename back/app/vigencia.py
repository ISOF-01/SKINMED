"""Hasta cuándo cubre una carta de consentimiento de tratamiento.

- Cada carta de tratamiento vale CONSENTIMIENTO_VIGENCIA_DIAS días (365 por defecto; 0 = no caduca).
- La carta genérica "Otro procedimiento" solo cubre el día en que se firmó (hora de Sinaloa): como no dice
  qué procedimiento es, no puede servir para uno distinto otro día.
- Por tratamiento cuenta la carta más reciente: si el paciente firmó después un "rechaza", la anterior ya no cubre
  (eso lo aplica utils.exigir_consentimiento_tratamiento).
"""
import os
import unicodedata
from datetime import datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

ZONA = ZoneInfo("America/Mazatlan")
GENERICO = "otro procedimiento"


def normal(texto: str) -> str:
    """'Toxina Botulínica ' -> 'toxina botulinica' (sin acentos ni mayúsculas) para comparar nombres de tratamiento."""
    sin_acentos = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode()
    return " ".join(sin_acentos.lower().split())


def ahora() -> datetime:
    return datetime.now(timezone.utc)


def vigencia_dias() -> int:
    return int(os.getenv("CONSENTIMIENTO_VIGENCIA_DIAS", "365"))


def vigente_hasta(tipo: str, tratamiento: str | None, fecha_firma: datetime) -> datetime | None:
    """Momento en que la carta deja de cubrir, o None si no caduca (o no es una carta de tratamiento)."""
    if tipo != "tratamiento":
        return None
    if normal(tratamiento or "") == GENERICO:
        dia = fecha_firma.astimezone(ZONA).date()
        return datetime.combine(dia + timedelta(days=1), time.min, tzinfo=ZONA)
    dias = vigencia_dias()
    return fecha_firma + timedelta(days=dias) if dias > 0 else None
