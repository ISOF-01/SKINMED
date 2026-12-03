import type { Consulta } from '@/features/expediente/tipos'
import type { SesionFoto } from './tipos'
import { diasHasta, fechaLocal, sumarDias } from '@/lib/utils'

/** La revaloración se programa a los 15 días del procedimiento (regla del consultorio). */
export const DIAS_REVALORACION = 15

export type EstadoRevaloracion =
  | { estado: 'hecha'; dias: number }
  | { estado: 'pendiente'; fecha: string; faltan: number }
  | { estado: 'vencida'; fecha: string; atraso: number }

export interface GrupoProcedimiento {
  clave: string
  /** Consulta con procedimientos; null = sesiones que no se pueden ligar a ningún procedimiento */
  consulta: Consulta | null
  titulo: string
  /** Fotos de antes del procedimiento (la sesión ligada a su consulta) */
  antes: SesionFoto | null
  /** Sesiones posteriores, hasta el siguiente procedimiento */
  revaloraciones: SesionFoto[]
  revaloracion: EstadoRevaloracion | null
}

const dia = (iso: string) => fechaLocal(new Date(iso))
const MS_DIA = 86_400_000

/**
 * Agrupa las sesiones de fotos por procedimiento:
 * - La sesión ligada a la nota de una consulta (nota_id) son las fotos de "antes" de ese procedimiento.
 * - Una sesión sin consulta se toma como revaloración del último procedimiento anterior a ella
 *   (o como "antes" si es del mismo día y ese procedimiento todavía no tiene fotos de antes).
 * Regresa los procedimientos del más reciente al más antiguo; las sesiones sueltas van al final.
 */
export function agruparPorProcedimiento(
  sesiones: SesionFoto[],
  consultas: Consulta[],
  hoy: Date = new Date(),
): GrupoProcedimiento[] {
  const procedimientos = consultas
    .filter((c) => c.procedimientos.length > 0)
    .sort((a, b) => a.fecha_hora.localeCompare(b.fecha_hora))

  const grupos = new Map<number, GrupoProcedimiento>(
    procedimientos.map((c) => [
      c.id,
      {
        clave: `consulta-${c.id}`,
        consulta: c,
        titulo: [...new Set(c.procedimientos.map((p) => p.nombre))].join(' · '),
        antes: null,
        revaloraciones: [],
        revaloracion: null,
      },
    ]),
  )
  const sueltas: SesionFoto[] = []

  for (const s of [...sesiones].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    const ligada = procedimientos.find((c) => s.nota_id !== null && c.nota.id === s.nota_id)
    if (ligada) {
      const g = grupos.get(ligada.id)!
      if (!g.antes) g.antes = s
      else g.revaloraciones.push(s)
      continue
    }
    const anterior = [...procedimientos].reverse().find((c) => dia(c.fecha_hora) <= dia(s.fecha))
    if (!anterior) {
      sueltas.push(s)
      continue
    }
    const g = grupos.get(anterior.id)!
    if (!g.antes && dia(anterior.fecha_hora) === dia(s.fecha)) g.antes = s
    else g.revaloraciones.push(s)
  }

  for (const g of grupos.values()) {
    const fechaProc = new Date(g.consulta!.fecha_hora)
    const primera = g.revaloraciones[0]
    if (primera) {
      g.revaloracion = { estado: 'hecha', dias: Math.round((Date.parse(primera.fecha) - fechaProc.getTime()) / MS_DIA) }
    } else {
      const fecha = sumarDias(fechaProc, DIAS_REVALORACION)
      const faltan = diasHasta(fecha, hoy)
      g.revaloracion = faltan >= 0 ? { estado: 'pendiente', fecha, faltan } : { estado: 'vencida', fecha, atraso: -faltan }
    }
  }

  const resultado = [...grupos.values()].reverse()
  if (sueltas.length) {
    resultado.push({
      clave: 'sin-procedimiento',
      consulta: null,
      titulo: 'Sesiones sin procedimiento',
      antes: null,
      revaloraciones: sueltas.reverse(),
      revaloracion: null,
    })
  }
  return resultado
}
