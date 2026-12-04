import { backend } from '@/lib/backend'
import type { Angulo, Fotografia, SesionFotoIn } from '@/lib/esquemas'
import type { EstadoAutorizacion } from './tipos'

/** Servicios de las pantallas de fotos (lib/backend.ts, con los datos tal como los da el backend). */
export const fotosApi = {
  /** Galería: sesiones del paciente con sus fotos (de la más antigua a la más nueva). */
  sesiones: (pacienteId: number) => backend.fotos.sesiones(pacienteId),

  /** Abre una sesión. El backend responde 403 si el paciente no autorizó fotografías. */
  crearSesion: (pacienteId: number, body: SesionFotoIn) => backend.fotos.crearSesion(pacienteId, body),

  /** Consultas (notas de evolución) del paciente, para agrupar las fotos por procedimiento. */
  consultas: (pacienteId: number) => backend.notas.listar(pacienteId),

  /** Sube la foto de un ángulo. Una foto por ángulo en cada sesión (409 si se repite). */
  subirFoto: (sesionId: number, angulo: Angulo, archivo: Blob) => backend.fotos.subir(sesionId, angulo, archivo),

  /** Imagen de una foto. Se descarga con el token porque el archivo solo se ve con sesión iniciada. */
  imagen: (foto: Fotografia) => backend.fotos.imagen(foto),

  /**
   * Autorización de fotografías más reciente del paciente (módulo consentimientos, una sola fuente).
   * Si firmó varias, cuenta la última. Solo un "acepta" permite tomar fotos.
   */
  autorizacion: async (pacienteId: number): Promise<EstadoAutorizacion> => {
    const ultima = (await backend.consentimientos.listar(pacienteId))
      .filter((c) => c.tipo === 'fotografia')
      .sort((a, b) => b.fecha_firma.localeCompare(a.fecha_firma))[0]
    if (!ultima) return { estado: 'sin-firma' }
    if (ultima.respuesta === 'acepta') return { estado: 'autorizada', firmado_en: ultima.fecha_firma }
    if (ultima.respuesta === 'rechaza') return { estado: 'rechazada', firmado_en: ultima.fecha_firma }
    return { estado: 'sin-respuesta', firmado_en: ultima.fecha_firma }
  },
}
