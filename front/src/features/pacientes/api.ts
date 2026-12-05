import { backend } from '@/lib/backend'
import type { PacienteIn } from '@/lib/esquemas'

export { mensajeDeError } from '@/lib/api'

export const pacientesApi = {
  /** Búsqueda y paginación en el backend: q busca en nombre, apellidos o folio. */
  /**
   * Con filtros: búsqueda y paginación en el backend (q busca en nombre, apellidos o folio).
   * Sin filtros: activos y dados de baja juntos (máximo 200 de cada uno), p. ej. para la Bitácora.
   */
  listar: async (filtros?: { q?: string; activo: boolean; limit: number; offset: number }) => {
    if (filtros) return backend.pacientes.listar(filtros)
    const [activos, dadosDeBaja] = await Promise.all([
      backend.pacientes.listar({ activo: true, limit: 200 }),
      backend.pacientes.listar({ activo: false, limit: 200 }),
    ])
    return [...activos, ...dadosDeBaja]
  },
  crear: (datos: PacienteIn) => backend.pacientes.crear(datos),
}
