import { api } from '@/lib/api'
import { consentimientosApi } from '@/features/consentimientos/api'
import { expedienteApi } from '@/features/expediente/api'
import type { Consulta, Pagina } from '@/features/expediente/tipos'
import type { Angulo, EstadoAutorizacion, Fotografia, SesionFoto, SesionFotoInput } from './tipos'
import * as mock from './mock'

/** Con VITE_USAR_MOCK=true las pantallas usan datos de prueba mientras el backend no está listo. */
const USA_MOCK = import.meta.env.VITE_USAR_MOCK === 'true'

/** Servicios de las pantallas de fotos: un método por endpoint (back/docs/endpoints.md). */
export const fotosApi = {
  /** Galería: sesiones del paciente con sus fotos (el backend las regresa de la más antigua a la más nueva). */
  sesiones: (pacienteId: number) =>
    USA_MOCK ? mock.sesiones(pacienteId) : api.get<SesionFoto[]>(`/pacientes/${pacienteId}/sesiones-foto`),

  /** Abre una sesión. El backend responde 403 si el paciente no firmó la autorización de fotos. */
  crearSesion: (pacienteId: number, body: SesionFotoInput) =>
    USA_MOCK
      ? mock.crearSesion(pacienteId, body)
      : api.post<SesionFoto>(`/pacientes/${pacienteId}/sesiones-foto`, body),

  /** Consultas del paciente, para agrupar las fotos por procedimiento (en mock incluye historial extra). */
  consultas: (pacienteId: number): Promise<Pagina<Consulta>> =>
    USA_MOCK ? mock.consultas(pacienteId) : expedienteApi.consultas(pacienteId, 200),

  /** Sube la foto de un ángulo (multipart). Una foto por ángulo en cada sesión (409 si se repite). */
  subirFoto: (sesionId: number, angulo: Angulo, archivo: Blob) => {
    if (USA_MOCK) return mock.subirFoto(sesionId, angulo, archivo)
    const datos = new FormData()
    datos.append('angulo', angulo)
    datos.append('archivo', archivo, `${angulo}.jpg`)
    return api.post<Fotografia>(`/sesiones-foto/${sesionId}/fotografias`, datos)
  },

  /** Imagen de una foto. Se descarga con el token porque el archivo solo se ve con sesión iniciada. */
  imagen: (foto: Fotografia) => (USA_MOCK ? mock.imagen(foto) : api.blob(foto.archivo_url)),

  /**
   * Autorización de fotografías más reciente, leída del módulo consentimientos (una sola fuente).
   * Si el paciente firmó varias, cuenta la última. Hoy el backend no guarda la respuesta (issue #6),
   * así que con el servidor real queda 'sin-respuesta' y la captura se bloquea por seguridad.
   */
  autorizacion: async (pacienteId: number): Promise<EstadoAutorizacion> => {
    if (USA_MOCK && mock.autorizacionForzada()) return { estado: 'autorizada', firmado_en: new Date().toISOString() }
    const ultima = (await consentimientosApi.listar(pacienteId))
      .filter((c) => c.tipo === 'fotografia')
      .sort((a, b) => b.firmado_en.localeCompare(a.firmado_en))[0]
    if (!ultima) return { estado: 'sin-firma' }
    if (ultima.respuesta === 'acepta') return { estado: 'autorizada', firmado_en: ultima.firmado_en }
    if (ultima.respuesta === 'rechaza') return { estado: 'rechazada', firmado_en: ultima.firmado_en }
    return { estado: 'sin-respuesta', firmado_en: ultima.firmado_en }
  },
}
