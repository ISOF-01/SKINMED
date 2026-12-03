import { api, ApiError } from '@/lib/api'
import type { Paciente, PacienteInput } from './tipos'
import * as mock from './mock'

const USA_MOCK = import.meta.env.VITE_USAR_MOCK === 'true'

export const pacientesApi = {
  listar: async () => {
    if (USA_MOCK) return mock.listar()
    const [activos, dadosDeAlta] = await Promise.all([
      api.get<Paciente[]>('/pacientes?activo=true&limit=200&offset=0'),
      api.get<Paciente[]>('/pacientes?activo=false&limit=200&offset=0'),
    ])
    return [...activos, ...dadosDeAlta]
  },
  crear: (datos: PacienteInput) =>
    USA_MOCK ? mock.crear(datos) : api.post<Paciente>('/pacientes', datos),
}

export function mensajeDeError(err: unknown, porDefecto: string): string {
  if (!(err instanceof ApiError)) return porDefecto
  try {
    const cuerpo = JSON.parse(err.message) as { detail?: unknown }
    if (typeof cuerpo.detail === 'string') return cuerpo.detail
    if (Array.isArray(cuerpo.detail)) return 'Revisa los campos marcados.'
  } catch {
    // El servidor puede responder texto plano.
  }
  return err.message || porDefecto
}
