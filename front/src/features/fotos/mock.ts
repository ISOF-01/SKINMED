import { ApiError } from '@/lib/api'
import * as expediente from '@/features/expediente/mock'
import type { Consulta, Medico, Pagina, TipoProcedimiento, Unidad } from '@/features/expediente/tipos'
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

// ---------- Historial de prueba de procedimientos (solo para fotos) ----------
// El expediente de prueba solo tiene 2 consultas (02/09 y 16/11/2026). Para ver cómo se comporta la galería
// con muchos procedimientos, aquí se agregan 7 más (2025-2026). No aparecen en las pantallas del expediente.

const MEDICO: Medico = { id: 1, nombre: 'Dr. Zaulo Emmanuel Alcaraz Hernández', cedula_profesional: '5833903' }

type Proc = [TipoProcedimiento, string, string, string, number, Unidad]
function consulta(id: number, fecha_hora: string, motivo: string, procs: Proc[]): Consulta {
  return {
    id,
    paciente_id: 142,
    fecha_hora,
    motivo,
    medico: MEDICO,
    nota: {
      id,
      texto: `${motivo}. Nota de prueba.`,
      diagnostico: null,
      indicaciones: null,
      signos_vitales: null,
      corrige_a_nota_id: null,
      creada_en: fecha_hora,
      medico: MEDICO,
    },
    procedimientos: procs.map(([tipo, nombre, zona, producto, cantidad, unidad], i) => ({
      id: id * 10 + i,
      consulta_id: id,
      tipo,
      nombre,
      zona,
      producto,
      lote: null,
      cantidad,
      unidad,
      observaciones: null,
      consentimiento_id: 10,
    })),
  }
}

/** [consulta, fecha de la revaloración (o null si no se hizo)] */
const HISTORIAL: [Consulta, string | null][] = [
  [consulta(101, '2025-03-10T17:20:00Z', 'Líneas de expresión en frente', [['botox', 'Toxina botulínica', 'Frente', 'Botox', 20, 'U']]), '2025-03-25T18:00:00Z'],
  [consulta(102, '2025-06-18T16:40:00Z', 'Aumento de labios', [['relleno', 'Ácido hialurónico', 'Labios', 'Juvéderm Ultra', 1, 'ml']]), '2025-07-03T17:10:00Z'],
  [consulta(103, '2025-09-22T18:30:00Z', 'Manchas en mejillas', [['laser', 'Láser fraccionado', 'Mejillas', 'CO2 fraccionado', 1, 'sesion']]), '2025-10-07T18:00:00Z'],
  [consulta(104, '2025-12-05T17:00:00Z', 'Retoque de toxina', [['botox', 'Toxina botulínica', 'Entrecejo', 'Botox', 15, 'U']]), null],
  [consulta(105, '2026-02-14T16:15:00Z', 'Ojeras', [['relleno', 'Ácido hialurónico', 'Surco lagrimal', 'Restylane', 0.5, 'ml']]), '2026-03-01T17:00:00Z'],
  [consulta(106, '2026-05-20T18:45:00Z', 'Líneas de expresión', [['botox', 'Toxina botulínica', 'Frente y patas de gallo', 'Dysport', 50, 'U']]), '2026-06-04T18:00:00Z'],
  [consulta(107, '2026-07-08T17:30:00Z', 'Textura de la piel', [['otro', 'Peeling químico', 'Rostro completo', 'Ácido glicólico 35 %', 1, 'sesion']]), '2026-07-23T17:00:00Z'],
]

/** Consultas para agrupar las fotos: las del expediente de prueba más el historial de arriba. */
export async function consultas(id: number): Promise<Pagina<Consulta>> {
  const base = await expediente.consultas(id)
  const items = [...base.items, ...HISTORIAL.map(([c]) => c)].sort((a, b) => b.fecha_hora.localeCompare(a.fecha_hora))
  return { items, total: items.length }
}

/** Qué juego de fotos de prueba (mock-fotos/s1..s3) usa cada sesión: 1 y 3 = antes, 2 = después. */
const JUEGO = new Map<number, 1 | 2 | 3>()
let siguienteFoto = 10
const historial = HISTORIAL.flatMap(([c, reval], i) => {
  const antesFecha = new Date(Date.parse(c.fecha_hora) - 5 * 60_000).toISOString()
  const lista: SesionFoto[] = []
  const idAntes = 100 + i * 2
  lista.push(sesion(idAntes, antesFecha, c.nota.id, siguienteFoto))
  JUEGO.set(idAntes, i % 2 === 0 ? 1 : 3)
  siguienteFoto += 3
  if (reval) {
    lista.push(sesion(idAntes + 1, reval, null, siguienteFoto))
    JUEGO.set(idAntes + 1, 2)
    siguienteFoto += 3
  }
  return lista
})

// Mismo orden que el backend: de la más antigua a la más nueva.
let SESIONES: SesionFoto[] = [
  ...historial,
  sesion(1, '2026-09-02T18:05:00Z', 1, 1), // antes del láser fraccionado (consulta 1)
  sesion(2, '2026-09-17T19:15:00Z', null, 4), // revaloración a los 15 días
  sesion(3, '2026-11-16T17:38:00Z', 2, 7), // antes de toxina y relleno (consulta 2)
]
JUEGO.set(1, 1).set(2, 2).set(3, 3)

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
  const url = FOTOS_PRUEBA[`./mock-fotos/s${JUEGO.get(f.sesion_id) ?? 0}-${f.angulo}.jpg`]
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
