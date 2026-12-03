import { api, ApiError } from '@/lib/api'

export interface UsuarioRegistrado {
  id: number
  nombre: string
  correo: string
  cedula_profesional: string | null
  activo: boolean
  creado_en: string
}

export interface RegistroInput {
  nombre: string
  correo: string
  contraseña: string
  cedula_profesional?: string
}

const USA_MOCK = import.meta.env.VITE_USAR_MOCK === 'true'

export const accesoApi = {
  registrar: (datos: RegistroInput) =>
    USA_MOCK
      ? Promise.resolve({
          id: 1,
          nombre: datos.nombre,
          correo: datos.correo,
          cedula_profesional: datos.cedula_profesional ?? null,
          activo: true,
          creado_en: new Date().toISOString(),
        } satisfies UsuarioRegistrado)
      : api.post<UsuarioRegistrado>('/auth/registro', datos),
}

export function mensajeDeError(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return 'No se pudo crear la cuenta. Inténtalo de nuevo más tarde.'
  }
  try {
    const cuerpo = JSON.parse(error.message) as { detail?: unknown }
    if (typeof cuerpo.detail === 'string') return cuerpo.detail
    if (Array.isArray(cuerpo.detail)) return 'Revisa los campos marcados.'
  } catch {
    // El servidor puede responder texto plano.
  }
  return error.message || 'No se pudo crear la cuenta.'
}
