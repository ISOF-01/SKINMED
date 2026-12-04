import { parseDecimal } from '@/lib/utils'

/** Rangos clínicos plausibles (adulto) para bloquear errores de captura, no para diagnosticar. */
export const RANGOS = {
  frecuencia_cardiaca: { min: 30, max: 220, unidad: 'lpm' },
  frecuencia_respiratoria: { min: 6, max: 60, unidad: 'rpm' },
  temperatura_c: { min: 34, max: 43, unidad: '°C' },
  peso_kg: { min: 2, max: 350, unidad: 'kg' },
  talla_cm: { min: 30, max: 250, unidad: 'cm' },
} as const

export type CampoRango = keyof typeof RANGOS

/** null si el texto está vacío o es válido; si no, el motivo para mostrarlo al médico. */
export function errorDeRango(campo: CampoRango, texto: string): string | null {
  const n = parseDecimal(texto)
  if (n === null) return null
  if (!Number.isFinite(n)) return 'escribe solo el número'
  const r = RANGOS[campo]
  if (n < r.min || n > r.max) return `entre ${r.min} y ${r.max} ${r.unidad}`
  return null
}
