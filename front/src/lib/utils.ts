import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

const SOLO_FECHA = /^\d{4}-\d{2}-\d{2}$/

/** "2026-11-16" → "16/11/2026"; un ISO con hora se convierte primero a hora local. */
export function formatFecha(iso: string): string {
  if (SOLO_FECHA.test(iso)) {
    const [y, m, d] = iso.split('-')
    return `${d}/${m}/${y}`
  }
  return new Date(iso).toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

/** ISO completo → "10:42" en hora local */
export function formatHora(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false })
}

/** "ZA" para "Dr. Zaulo Alcaraz", "VR" para "Valeria (PRUEBA) Rubio": sin títulos ni palabras que no empiezan con letra. */
export function iniciales(nombre: string): string {
  return nombre
    .replace(/^(dr|dra)\.?\s+/i, '')
    .split(/\s+/)
    .filter((p) => /^\p{L}/u.test(p))
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
}

/** Fecha local en formato "YYYY-MM-DD" (sin pasar por UTC). */
export function fechaLocal(fecha: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${fecha.getFullYear()}-${p(fecha.getMonth() + 1)}-${p(fecha.getDate())}`
}

export function sumarDias(fecha: Date, dias: number): string {
  const d = new Date(fecha)
  d.setDate(d.getDate() + dias)
  return fechaLocal(d)
}

/** Días naturales desde hoy (local) hasta una fecha "YYYY-MM-DD"; negativo si ya pasó. */
export function diasHasta(fecha: string, hoy: Date = new Date()): number {
  const [y, m, d] = fecha.split('-').map(Number)
  const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
  return Math.round((new Date(y, m - 1, d).getTime() - inicio.getTime()) / 86_400_000)
}

/** Número decimal aceptando coma o punto ("1,5" → 1.5). Vacío → null; inválido → NaN. */
export function parseDecimal(v: string): number | null {
  const t = v.trim()
  return t === '' ? null : Number(t.replace(',', '.'))
}
