// Cliente HTTP del backend. Las pantallas no lo usan directo: llaman a `backend` (lib/backend.ts).
import { cache, esArchivoFijo } from './cache'
import { sesion } from './sesion'

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

async function send(path: string, options: RequestInit = {}): Promise<Response> {
  const token = sesion.token()
  const isForm = options.body instanceof FormData
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      ...(isForm ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })
  if (!res.ok) {
    // Sesión vencida o token inválido: se cierra la sesión y se vuelve al inicio de sesión.
    if (res.status === 401 && token) sesion.expirar()
    const text = await res.text()
    throw new ApiError(res.status, text || res.statusText)
  }
  // Al cambiar su contraseña, las sesiones anteriores se cierran y el backend manda un token nuevo para esta.
  const nuevo = res.headers.get('X-Nuevo-Token')
  if (nuevo) sesion.guardar(nuevo)
  return res
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await send(path, options)
  return res.status === 204 ? (undefined as T) : res.json()
}

/** Guardar algo (POST/PUT/PATCH/DELETE): si sale bien, la caché se borra para que nada se muestre viejo. */
async function escribir<T>(path: string, options: RequestInit): Promise<T> {
  const datos = await request<T>(path, options)
  cache.invalidar()
  return datos
}

const json = (body: unknown) => (body instanceof FormData ? body : JSON.stringify(body))

export const api = {
  /** GET con caché en memoria (lib/cache.ts). */
  get: <T>(path: string) => cache.obtener<T>(path, async () => (await send(path)).text()),
  post: <T>(path: string, body?: unknown) => escribir<T>(path, { method: 'POST', body: json(body) }),
  put: <T>(path: string, body?: unknown) => escribir<T>(path, { method: 'PUT', body: json(body) }),
  patch: <T>(path: string, body?: unknown) => escribir<T>(path, { method: 'PATCH', body: json(body) }),
  delete: <T>(path: string) => escribir<T>(path, { method: 'DELETE' }),
  /** Archivos protegidos (fotos, firmas, PDF): se descargan con el token y se muestran con URL.createObjectURL.
   *  Fotos y firmas se guardan en la caché (no cambian); los PDF se piden cada vez. */
  blob: (path: string) => {
    const traer = async () => (await send(path)).blob()
    return esArchivoFijo(path) ? cache.archivo(path, traer) : traer()
  },
}

/** Texto para el usuario a partir de un error de la API ({ "detail": "..." } o texto plano). */
export function mensajeDeError(err: unknown, porDefecto: string): string {
  if (!(err instanceof ApiError)) return err instanceof Error && err.message ? err.message : porDefecto
  try {
    const cuerpo = JSON.parse(err.message) as { detail?: unknown }
    if (typeof cuerpo.detail === 'string') return cuerpo.detail
    if (Array.isArray(cuerpo.detail)) return 'Revisa los campos marcados.'
  } catch {
    // El servidor puede responder texto plano.
  }
  return err.message || porDefecto
}
