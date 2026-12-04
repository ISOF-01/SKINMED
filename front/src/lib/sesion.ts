/**
 * Sesión del médico: el token de POST /auth/login vive en localStorage.
 * Dura TOKEN_HORAS en el backend (8 h por defecto); al vencer, la API responde 401
 * y `api.ts` llama a `expirar()`.
 */
const CLAVE = 'token'

export const sesion = {
  token: () => localStorage.getItem(CLAVE),
  iniciada: () => Boolean(localStorage.getItem(CLAVE)),
  guardar: (token: string) => localStorage.setItem(CLAVE, token),
  cerrar: () => localStorage.removeItem(CLAVE),
  /** Cierra la sesión y manda al inicio de sesión, recordando a dónde quería ir el médico. */
  expirar: () => {
    localStorage.removeItem(CLAVE)
    const { pathname, search } = window.location
    if (pathname !== '/login') window.location.assign(`/login?siguiente=${encodeURIComponent(pathname + search)}&vencida=1`)
  },
}
