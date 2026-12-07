"""Límite de intentos de contraseña (login, verificar contraseña y salida del modo captura).

Después de INTENTOS_MAXIMOS (5) fallos con la misma llave en INTENTOS_MINUTOS (15) minutos, se bloquea esa llave
hasta que pasen los minutos. Un acierto borra los fallos. Vive en memoria: si el backend corre en varios procesos,
cada uno lleva su cuenta (sigue frenando a quien prueba contraseñas una tras otra).
"""
import os
import threading
import time

from fastapi import HTTPException

_fallos: dict[str, list[float]] = {}
_candado = threading.Lock()


def _maximo() -> int:
    return int(os.getenv("INTENTOS_MAXIMOS", "5"))


def _ventana() -> float:
    return float(os.getenv("INTENTOS_MINUTOS", "15")) * 60


def _vigentes(llave: str, ahora: float) -> list[float]:
    recientes = [t for t in _fallos.get(llave, []) if ahora - t < _ventana()]
    if recientes:
        _fallos[llave] = recientes
    else:
        _fallos.pop(llave, None)
    return recientes


def revisar(llave: str) -> None:
    """429 si la llave está bloqueada. Llamar ANTES de comprobar la contraseña."""
    ahora = time.monotonic()
    with _candado:
        recientes = _vigentes(llave, ahora)
        if len(recientes) >= _maximo():
            minutos = max(1, round((_ventana() - (ahora - recientes[0])) / 60))
            raise HTTPException(429, f"Demasiados intentos con contraseña incorrecta. Espera {minutos} min y vuelve a intentar.",
                                headers={"Retry-After": str(minutos * 60)})


def fallo(llave: str) -> None:
    with _candado:
        _fallos.setdefault(llave, []).append(time.monotonic())


def acierto(llave: str) -> None:
    with _candado:
        _fallos.pop(llave, None)


def limpiar() -> None:
    """Solo para las pruebas."""
    with _candado:
        _fallos.clear()
