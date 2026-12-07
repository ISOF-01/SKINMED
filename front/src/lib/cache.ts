/**
 * Caché en memoria de las respuestas del backend (solo mientras la pestaña está abierta; nunca en disco, porque son
 * datos clínicos).
 *
 * - GET: la primera vez se pide al backend; después se responde al instante con la copia. Si la copia tiene más de
 *   FRESCO_MS, además se vuelve a pedir en segundo plano y, si cambió, se avisa a las pantallas que la usan
 *   (useAsync las vuelve a pintar sin parpadeo). Dos pantallas que piden lo mismo a la vez comparten una sola petición.
 * - Cualquier POST/PUT/PATCH/DELETE que sale bien borra todo: después de guardar, nada se muestra viejo.
 * - Al iniciar o cerrar sesión también se borra todo (ver sesion.ts).
 * - Fotos y firmas no cambian nunca una vez guardadas: se guardan aparte (máx. MAX_ARCHIVOS) y no caducan.
 */
const FRESCO_MS = 30_000
const MAX_ARCHIVOS = 120

type Entrada = { datos?: unknown; texto?: string; en: number; pendiente?: Promise<unknown> }

const respuestas = new Map<string, Entrada>()
const archivos = new Map<string, Promise<Blob>>()
const oyentes = new Set<(ruta: string) => void>()
let recolector: Set<string> | null = null

/** Fotos y firmas: su contenido no cambia (cada una tiene su propio id). Los PDF sí pueden cambiar: no se guardan. */
export const esArchivoFijo = (ruta: string) => /\/fotografias\/\d+\/archivo$|\/firma$/.test(ruta)

export const cache = {
  /** GET con caché. `traer` hace la petición real y devuelve el texto de la respuesta. */
  obtener<T>(ruta: string, traer: () => Promise<string>): Promise<T> {
    recolector?.add(ruta)
    const entrada = respuestas.get(ruta)
    if (entrada && entrada.texto !== undefined) {
      if (Date.now() - entrada.en > FRESCO_MS && !entrada.pendiente) void pedir(ruta, traer).catch(() => {})
      return Promise.resolve(entrada.datos as T)
    }
    if (entrada?.pendiente) return entrada.pendiente as Promise<T>
    return pedir(ruta, traer) as Promise<T>
  },

  /** Foto o firma con caché (sin caducidad). */
  archivo(ruta: string, traer: () => Promise<Blob>): Promise<Blob> {
    const guardado = archivos.get(ruta)
    if (guardado) {
      archivos.delete(ruta) // la vuelve la más reciente
      archivos.set(ruta, guardado)
      return guardado
    }
    const promesa = traer()
    archivos.set(ruta, promesa)
    promesa.catch(() => archivos.delete(ruta))
    while (archivos.size > MAX_ARCHIVOS) archivos.delete(archivos.keys().next().value as string)
    return promesa
  },

  /** Borra todas las respuestas (después de guardar algo). Las fotos y firmas se quedan: no cambian. */
  invalidar() {
    respuestas.clear()
  },

  /** Olvida una respuesta: la próxima vez se pide al backend (recargar() de useAsync). */
  olvidar(ruta: string) {
    respuestas.delete(ruta)
  },

  /** Borra todo, fotos incluidas (al iniciar o cerrar sesión). */
  vaciar() {
    respuestas.clear()
    archivos.clear()
  },

  /** Avisa cuando una respuesta GET cambió al revalidarse en segundo plano. Devuelve la función para dejar de oír. */
  alCambiar(oyente: (ruta: string) => void) {
    oyentes.add(oyente)
    return () => {
      oyentes.delete(oyente)
    }
  },

  /** Ejecuta `fn` y anota qué rutas GET pidió al empezar (para saber a qué pantalla avisar cuando cambien). */
  recolectar<T>(fn: () => T): { resultado: T; rutas: Set<string> } {
    const rutas = new Set<string>()
    const anterior = recolector
    recolector = rutas
    try {
      return { resultado: fn(), rutas }
    } finally {
      recolector = anterior
    }
  },
}

function pedir(ruta: string, traer: () => Promise<string>): Promise<unknown> {
  const previa = respuestas.get(ruta)
  const pendiente = traer().then(
    (texto) => {
      const datos: unknown = texto ? JSON.parse(texto) : undefined
      const actual = respuestas.get(ruta)
      // Si mientras tanto se guardó algo (invalidar), esta respuesta puede ser vieja: no se guarda.
      if (actual?.pendiente === pendiente) {
        respuestas.set(ruta, { datos, texto, en: Date.now() })
        if (previa?.texto !== undefined && previa.texto !== texto) oyentes.forEach((o) => o(ruta))
      }
      return datos
    },
    (error: unknown) => {
      const actual = respuestas.get(ruta)
      if (actual?.pendiente === pendiente) {
        if (actual.texto === undefined) respuestas.delete(ruta)
        else respuestas.set(ruta, { ...actual, pendiente: undefined })
      }
      throw error
    },
  )
  respuestas.set(ruta, { ...(previa ?? { en: 0 }), pendiente })
  return pendiente
}
