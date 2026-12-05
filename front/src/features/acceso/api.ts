import { ApiError } from '@/lib/api'
import { backend } from '@/lib/backend'
import type { RegistroIn, Usuario } from '@/lib/esquemas'

export type UsuarioRegistrado = Usuario
export type RegistroInput = RegistroIn

export const accesoApi = {
  registrar: (datos: RegistroIn) => backend.auth.registro(datos),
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
