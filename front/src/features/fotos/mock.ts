import { ApiError } from '@/lib/api'
import * as expediente from '@/features/expediente/mock'
import type { Angulo, Fotografia, SesionFoto, SesionFotoInput } from './tipos'

/**
 * Datos de prueba con la misma forma que la API, para desarrollar sin backend.
 * La autorización de fotos sale de los datos de prueba de consentimientos (Yuriana): ahí la paciente 142
 * firmó que NO autoriza, así que la captura empieza bloqueada. Para probar otros estados (solo en modo mock):
 *   ?escenario=vacio       → paciente sin fotos
 *   ?escenario=autorizada  → se ignora la autorización de prueba y se permite tomar fotos
 */

const error = (status: number, detail: string) => new ApiError(status, JSON.stringify({ detail }))
const espera = <T>(v: T, ms = 250) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), ms))

type Escenario = 'normal' | 'vacio' | 'autorizada'
function escenario(): Escenario {
  const e = new URLSearchParams(window.location.search).get('escenario')
  return e === 'vacio' || e === 'autorizada' ? e : 'normal'
}

/** ?escenario=autorizada: permite la captura sin pasar por la firma de prueba. */
export const autorizacionForzada = () => escenario() === 'autorizada'

const foto = (id: number, sesion_id: number, angulo: Angulo, creado_en: string): Fotografia => ({
  id,
  sesion_id,
  angulo,
  creado_en,
  archivo_url: `/fotografias/${id}/archivo`,
})

const sesion = (id: number, fecha: string, nota_id: number | null, primeraFoto: number): SesionFoto => ({
  id,
  paciente_id: 142,
  medico_id: 1,
  nota_id,
  fecha,
  fotografias: [
    foto(primeraFoto, id, 'frente', fecha),
    foto(primeraFoto + 1, id, 'perfil_derecho', fecha),
    foto(primeraFoto + 2, id, 'perfil_izquierdo', fecha),
  ],
})

// Mismo orden que el backend: de la más antigua a la más nueva.
let SESIONES: SesionFoto[] = [
  sesion(1, '2026-09-02T18:05:00Z', 1, 1), // antes del láser fraccionado (consulta 1)
  sesion(2, '2026-09-17T19:15:00Z', null, 4), // revaloración a los 15 días
  sesion(3, '2026-11-16T17:38:00Z', 2, 7), // antes de toxina y relleno (consulta 2)
]

/** Fotos tomadas en la sesión de prueba (se guardan en memoria mientras la página está abierta) */
const SUBIDAS = new Map<number, Blob>()

export async function sesiones(id: number): Promise<SesionFoto[]> {
  await expediente.paciente(id) // 404 si el paciente no existe
  return espera(escenario() === 'vacio' ? [] : SESIONES.filter((s) => s.paciente_id === id))
}

export async function crearSesion(id: number, body: SesionFotoInput): Promise<SesionFoto> {
  await expediente.paciente(id)
  const nueva: SesionFoto = {
    id: Math.max(0, ...SESIONES.map((s) => s.id)) + 1,
    paciente_id: id,
    medico_id: 1,
    nota_id: body.nota_id,
    fecha: new Date().toISOString(),
    fotografias: [],
  }
  SESIONES = [...SESIONES, nueva]
  return espera(nueva, 300)
}

export async function subirFoto(sesionId: number, angulo: Angulo, archivo: Blob): Promise<Fotografia> {
  const s = SESIONES.find((x) => x.id === sesionId)
  if (!s) throw error(404, 'Sesión de fotos no encontrada')
  if (s.fotografias.some((f) => f.angulo === angulo)) throw error(409, `Esta sesión ya tiene la foto de '${angulo}'`)
  const id = Math.max(0, ...SESIONES.flatMap((x) => x.fotografias.map((f) => f.id))) + 1
  const nueva = foto(id, sesionId, angulo, new Date().toISOString())
  s.fotografias.push(nueva)
  SUBIDAS.set(id, archivo)
  return espera(nueva, 400)
}

/** Fotos de prueba de las 3 sesiones de la paciente 142 (mock-fotos/s{sesión}-{ángulo}.jpg). */
const FOTOS_PRUEBA = import.meta.glob('./mock-fotos/*.jpg', { eager: true, query: '?url', import: 'default' }) as Record<
  string,
  string
>

export async function imagen(f: Fotografia): Promise<Blob> {
  const subida = SUBIDAS.get(f.id)
  if (subida) return espera(subida, 100)
  const url = FOTOS_PRUEBA[`./mock-fotos/s${f.sesion_id}-${f.angulo}.jpg`]
  if (url) return (await fetch(url)).blob()
  // Sesiones sin foto de prueba: silueta de relleno.
  return new Promise((r) => setTimeout(() => r(new Blob([svgFoto(f.angulo)], { type: 'image/svg+xml' })), 150))
}

/** Imagen de relleno: silueta sobre fondo cálido (no son fotos reales de pacientes). */
function svgFoto(angulo: Angulo): string {
  const fondos = ['#f4d3c4', '#e6b9a6']
  const cabeza =
    angulo === 'frente'
      ? '<ellipse cx="150" cy="170" rx="70" ry="92"/><rect x="118" y="250" width="64" height="70" rx="20"/>'
      : angulo === 'perfil_derecho'
        ? '<path d="M110 90 q90 -30 115 70 l18 32 -16 8 q4 40 -22 62 q-40 30 -95 10 z"/><rect x="110" y="250" width="60" height="70" rx="20"/>'
        : '<path d="M190 90 q-90 -30 -115 70 l-18 32 16 8 q-4 40 22 62 q40 30 95 10 z"/><rect x="130" y="250" width="60" height="70" rx="20"/>'
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400" width="300" height="400">
  <defs><radialGradient id="g" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="${fondos[0]}"/><stop offset="1" stop-color="${fondos[1]}"/></radialGradient></defs>
  <rect width="300" height="400" fill="url(#g)"/>
  <g fill="#000" fill-opacity="0.08">${cabeza}</g>
</svg>`
}
