import { backend } from '@/lib/backend'
import type { PacienteIn, PacienteListItem } from '@/lib/esquemas'

export { mensajeDeError } from '@/lib/api'

const POR_PAGINA = 200

async function todos(activo: boolean): Promise<PacienteListItem[]> {
  const lista: PacienteListItem[] = []
  for (let offset = 0; ; offset += POR_PAGINA) {
    const pagina = await backend.pacientes.listar({ activo, limit: POR_PAGINA, offset })
    lista.push(...pagina)
    if (pagina.length < POR_PAGINA) return lista
  }
}

export const pacientesApi = {
  /** Búsqueda y paginación en el backend: q busca en nombre, apellidos o folio. */
  /**
   * Con filtros: búsqueda y paginación en el backend (q busca en nombre, apellidos o folio).
   * Sin filtros: TODOS los pacientes, activos y dados de baja (p. ej. nombres en la Agenda y la Bitácora).
   * Se piden de 200 en 200 (el máximo del backend) hasta que no queden más.
   */
  listar: async (filtros?: { q?: string; activo: boolean; limit: number; offset: number }) => {
    if (filtros) return backend.pacientes.listar(filtros)
    const [activos, dadosDeBaja] = await Promise.all([todos(true), todos(false)])
    return [...activos, ...dadosDeBaja]
  },
  crear: (datos: PacienteIn) => backend.pacientes.crear(datos),
}
