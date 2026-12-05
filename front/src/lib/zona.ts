/**
 * Fechas y horas en la zona del consultorio (Culiacán: America/Mazatlan), sin importar la zona
 * de la tablet. El backend guarda fecha_hora en UTC; aquí se calculan los límites del día y se
 * muestran las horas en la zona del consultorio (issue #27: correctas también cerca de medianoche).
 */
export const ZONA = 'America/Mazatlan'

const partesFecha = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' })
const partesHora = new Intl.DateTimeFormat('es-MX', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hour12: false })
const desfase = new Intl.DateTimeFormat('en-US', { timeZone: ZONA, timeZoneName: 'longOffset' })

/** Día (AAAA-MM-DD) en la zona del consultorio. */
export function diaEnZona(fecha: Date | string = new Date()): string {
  return partesFecha.format(typeof fecha === 'string' ? new Date(fecha) : fecha)
}

/** "09:30" en la zona del consultorio. */
export function horaEnZona(iso: string): string {
  return partesHora.format(new Date(iso))
}

/** Minutos que hay que sumar a UTC para obtener la hora del consultorio en ese instante (−420 en Culiacán). */
function minutosDesfase(instante: Date): number {
  const nombre = desfase.formatToParts(instante).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT'
  const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(nombre)
  if (!m) return 0
  const minutos = Number(m[2]) * 60 + Number(m[3] ?? 0)
  return m[1] === '-' ? -minutos : minutos
}

/** Instante (ISO en UTC) que corresponde a `dia` a la hora `hora` (HH:mm) en el consultorio. */
export function aInstante(dia: string, hora = '00:00'): string {
  const [a, m, d] = dia.split('-').map(Number)
  const [h, min] = hora.split(':').map(Number)
  const comoUtc = Date.UTC(a, m - 1, d, h, min)
  // Dos pasadas por si el desfase cambia ese día (horario de verano en otras zonas).
  let instante = comoUtc - minutosDesfase(new Date(comoUtc)) * 60_000
  instante = comoUtc - minutosDesfase(new Date(instante)) * 60_000
  return new Date(instante).toISOString()
}

/** Suma días a un AAAA-MM-DD (sin zonas de por medio). */
export function sumarDiasA(dia: string, dias: number): string {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10)
}

/** Lunes de la semana de `dia`. */
export function lunesDe(dia: string): string {
  const [a, m, d] = dia.split('-').map(Number)
  const semana = new Date(Date.UTC(a, m - 1, d)).getUTCDay() // 0 = domingo
  return sumarDiasA(dia, semana === 0 ? -6 : 1 - semana)
}

/** Rango [desde, hasta] en ISO para pedir al backend los días [dia, dia + dias). */
export function rangoDias(dia: string, dias = 1): { desde: string; hasta: string } {
  const fin = new Date(new Date(aInstante(sumarDiasA(dia, dias))).getTime() - 1)
  return { desde: aInstante(dia), hasta: fin.toISOString() }
}

/** "viernes 5 de diciembre" */
export function diaLargo(dia: string, conAnio = false): string {
  return new Date(aInstante(dia, '12:00')).toLocaleDateString('es-MX', {
    timeZone: ZONA,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(conAnio ? { year: 'numeric' } : {}),
  })
}

/** "lun 1" */
export function diaCorto(dia: string): string {
  return new Date(aInstante(dia, '12:00')).toLocaleDateString('es-MX', { timeZone: ZONA, weekday: 'short', day: 'numeric' })
}
