/**
 * Sesión del médico: el token de POST /auth/login vive en localStorage.
 * Dura TOKEN_HORAS en el backend (8 h por defecto); al vencer, la API responde 401
 * y `api.ts` llama a `expirar()`.
 */
import { cache } from './cache'

const CLAVE = 'token'

export const sesion = {
  token: () => localStorage.getItem(CLAVE),
  iniciada: () => Boolean(localStorage.getItem(CLAVE)),
  guardar: (token: string) => {
    // Otra cuenta (o la misma con contraseña nueva): nada de la caché anterior se reutiliza.
    if (localStorage.getItem(CLAVE) !== token) cache.vaciar()
    localStorage.setItem(CLAVE, token)
  },
  cerrar: () => {
    cache.vaciar()
    localStorage.removeItem(CLAVE)
  },
  /** Cierra la sesión y manda al inicio de sesión, recordando a dónde quería ir el médico. */
  expirar: () => {
    cache.vaciar()
    localStorage.removeItem(CLAVE)
    const { pathname, search } = window.location
    if (pathname !== '/login') window.location.assign(`/login?siguiente=${encodeURIComponent(pathname + search)}&vencida=1`)
  },
}
