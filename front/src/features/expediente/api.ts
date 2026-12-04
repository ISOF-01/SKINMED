import { ApiError } from '@/lib/api'
import { backend } from '@/lib/backend'
import type { HistoriaIn, NotaIn } from '@/lib/esquemas'

export { mensajeDeError } from '@/lib/api'

/** Servicios de las pantallas del expediente (lib/backend.ts, con los datos tal como los da el backend). */
export const expedienteApi = {
  paciente: (id: number) => backend.pacientes.ver(id),

  /** Notas de evolución (consultas), de la más reciente a la más antigua. */
  consultas: (id: number) => backend.notas.listar(id),

  consentimientos: (id: number) => backend.consentimientos.listar(id),

  crearConsulta: (id: number, body: NotaIn) => backend.notas.crear(id, body),

  /** Próxima revaloración programada del paciente (agenda), o null. */
  proximaRevaloracion: async (id: number) => {
    const ahora = new Date().toISOString()
    const citas = await backend.citas.listar({ paciente_id: id, estado: 'programada', desde: ahora })
    return citas.find((c) => c.tipo === 'revaloracion') ?? null
  },

  programarRevaloracion: (pacienteId: number, fecha_hora: string) =>
    backend.citas.crear({ paciente_id: pacienteId, fecha_hora, tipo: 'revaloracion' }),

  /** null si el paciente todavía no tiene historia clínica (el backend responde 404). */
  historiaClinica: async (id: number) => {
    try {
      return await backend.historiaClinica.ver(id)
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null
      throw err
    }
  },

  guardarHistoriaClinica: (id: number, body: HistoriaIn, existe: boolean) =>
    existe ? backend.historiaClinica.editar(id, body) : backend.historiaClinica.crear(id, body),

  medicoActual: () => backend.auth.yo(),
}
