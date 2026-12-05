import { backend } from '@/lib/backend'
import type { ConsentimientoIn } from '@/lib/esquemas'

export const consentimientosApi = {
  listar: (pacienteId: number) => backend.consentimientos.listar(pacienteId),

  guardar: (pacienteId: number, datos: ConsentimientoIn) => backend.consentimientos.crear(pacienteId, datos),

  /**
   * Todavía no existe el endpoint del PDF (issue de backend #26). Mientras tanto el botón se oculta
   * (PDF_DISPONIBLE = false); cuando exista, cambiar esto por api.blob y descargar el archivo.
   */
  descargarPdf: (_pacienteId: number, _id: number): Promise<void> =>
    Promise.reject(new Error('El servicio para generar el PDF todavía no existe.')),
}

/** Cambiar a true cuando el backend tenga el endpoint del PDF (issue #26). */
export const PDF_DISPONIBLE = false
