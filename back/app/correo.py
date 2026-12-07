"""Envío de correos con Gmail (SMTP + contraseña de aplicación).

Se configura con dos variables de entorno (o en el .env de back/):
    GMAIL_USUARIO          la cuenta de Gmail del consultorio, p. ej. skinmed.consultorio@gmail.com
    GMAIL_CONTRASENA_APP   contraseña de aplicación de 16 letras (no la contraseña normal de la cuenta).
                           Se crea en https://myaccount.google.com/apppasswords con la verificación en 2 pasos activa.
Opcional: CORREO_NOMBRE_REMITENTE (lo que ve el paciente como remitente; por defecto, SKINMED).
"""
import os
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr

SERVIDOR = "smtp.gmail.com"
PUERTO = 465  # SMTP con SSL


class CorreoNoConfigurado(RuntimeError):
    """Faltan GMAIL_USUARIO o GMAIL_CONTRASENA_APP."""


class ErrorDeEnvio(RuntimeError):
    """Gmail rechazó el correo o no se pudo conectar."""


def _usuario() -> str:
    return os.getenv("GMAIL_USUARIO", "").strip()


def _clave() -> str:
    # Google muestra la contraseña de aplicación en 4 grupos ("abcd efgh ijkl mnop"): los espacios no cuentan.
    return os.getenv("GMAIL_CONTRASENA_APP", "").replace(" ", "")


def configurado() -> bool:
    return bool(_usuario() and _clave())


def enviar(destino: str, asunto: str, texto: str, html: str | None = None) -> None:
    """Envía un correo desde la cuenta de Gmail del consultorio. Lanza CorreoNoConfigurado o ErrorDeEnvio."""
    if not configurado():
        raise CorreoNoConfigurado("Faltan GMAIL_USUARIO y GMAIL_CONTRASENA_APP en el entorno del backend")
    mensaje = EmailMessage()
    mensaje["From"] = formataddr((os.getenv("CORREO_NOMBRE_REMITENTE", "SKINMED"), _usuario()))
    mensaje["To"] = destino
    mensaje["Subject"] = asunto
    mensaje.set_content(texto)
    if html:
        mensaje.add_alternative(html, subtype="html")
    try:
        with smtplib.SMTP_SSL(SERVIDOR, PUERTO, context=ssl.create_default_context(), timeout=20) as smtp:
            smtp.login(_usuario(), _clave())
            smtp.send_message(mensaje)
    except smtplib.SMTPAuthenticationError as e:
        raise ErrorDeEnvio("Gmail rechazó el usuario o la contraseña de aplicación") from e
    except (smtplib.SMTPException, OSError) as e:
        raise ErrorDeEnvio(f"No se pudo enviar el correo: {e}") from e
