import { backend } from '@/lib/backend'
import type { PacienteIn } from '@/lib/esquemas'

export { mensajeDeError } from '@/lib/api'

export const pacientesApi = {
  /** Activos y dados de baja (el backend devuelve como máximo 200 por llamada). */
  listar: async () => {
    const [activos, dadosDeAlta] = await Promise.all([
      backend.pacientes.listar({ activo: true, limit: 200 }),
      backend.pacientes.listar({ activo: false, limit: 200 }),
    ])
    return [...activos, ...dadosDeAlta]
  },
  crear: (datos: PacienteIn) => backend.pacientes.crear(datos),
}
