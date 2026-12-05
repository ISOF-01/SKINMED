import { backend } from '@/lib/backend'
import { descargarArchivo } from '@/lib/descargar'
import type { Consentimiento, ConsentimientoIn } from '@/lib/esquemas'

export const consentimientosApi = {
  listar: (pacienteId: number) => backend.consentimientos.listar(pacienteId),

  guardar: (pacienteId: number, datos: ConsentimientoIn) => backend.consentimientos.crear(pacienteId, datos),

  /**
   * Descarga el PDF de la carta (`pdf_url`, con el formato de la carta en papel). Se pide con el token
   * de la sesión, así que no basta un enlace: se guarda con un <a download> temporal.
   */
  descargarPdf: async (carta: Consentimiento, folio: string) =>
    descargarArchivo(await backend.consentimientos.pdf(carta), `consentimiento-${folio}-${carta.id}.pdf`),
}
