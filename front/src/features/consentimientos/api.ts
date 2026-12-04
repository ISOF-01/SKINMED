import { backend } from '@/lib/backend'
import type { ConsentimientoIn } from '@/lib/esquemas'
import { TEXTO_PENDIENTE } from './cartas'

export const consentimientosApi = {
  listar: (pacienteId: number) => backend.consentimientos.listar(pacienteId),

  guardar: (pacienteId: number, datos: ConsentimientoIn) => {
    // No se registra como firmada una carta que todavía no tiene texto aprobado.
    if (datos.texto_carta.includes(TEXTO_PENDIENTE)) {
      return Promise.reject(new Error('Esta carta todavía no tiene un texto aprobado. Avisa a tu médico.'))
    }
    return backend.consentimientos.crear(pacienteId, datos)
  },

  /** Todavía no existe un servicio que genere el PDF: se informa el error en lugar de simularlo. */
  descargarPdf: (_pacienteId: number, _id: number): Promise<void> =>
    Promise.reject(new Error('El servicio para generar el PDF todavía no existe.')),
}
