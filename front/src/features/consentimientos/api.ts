import { backend } from '@/lib/backend'
import type { Consentimiento, ConsentimientoIn } from '@/lib/esquemas'

export const consentimientosApi = {
  listar: (pacienteId: number) => backend.consentimientos.listar(pacienteId),

  guardar: (pacienteId: number, datos: ConsentimientoIn) => backend.consentimientos.crear(pacienteId, datos),

  /**
   * Descarga el PDF de la carta (`pdf_url`, con el formato de la carta en papel). Se pide con el token
   * de la sesión, así que no basta un enlace: se guarda con un <a download> temporal.
   */
  descargarPdf: async (carta: Consentimiento, folio: string) => {
    const url = URL.createObjectURL(await backend.consentimientos.pdf(carta))
    const enlace = document.createElement('a')
    enlace.href = url
    enlace.download = `consentimiento-${folio}-${carta.id}.pdf`
    document.body.append(enlace)
    enlace.click()
    enlace.remove()
    // Se libera después: algunos navegadores todavía leen el archivo justo después del clic.
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
  },
}
