import { backend } from '@/lib/backend'
import type { ConsentimientoIn } from '@/lib/esquemas'

export const consentimientosApi = {
  listar: (pacienteId: number) => backend.consentimientos.listar(pacienteId),

  guardar: (pacienteId: number, datos: ConsentimientoIn) => backend.consentimientos.crear(pacienteId, datos),

  /** Todavía no existe un servicio que genere el PDF: se informa el error en lugar de simularlo. */
  descargarPdf: (_pacienteId: number, _id: number): Promise<void> =>
    Promise.reject(new Error('El servicio para generar el PDF todavía no existe.')),
}
