import type { Nota, SesionFoto } from '@/lib/esquemas'
import { diasHasta, fechaLocal, sumarDias } from '@/lib/utils'

/** La revaloración se programa a los 15 días del procedimiento (regla del consultorio). */
export const DIAS_REVALORACION = 15

export type EstadoRevaloracion =
  | { estado: 'hecha'; dias: number }
  | { estado: 'pendiente'; fecha: string; faltan: number }
  | { estado: 'vencida'; fecha: string; atraso: number }

export interface GrupoProcedimiento {
  clave: string
  /** Consulta (nota de evolución) con procedimientos; null = sesiones que no se pueden ligar a ningún procedimiento */
  consulta: Nota | null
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
  consultas: Nota[],
  hoy: Date = new Date(),
): GrupoProcedimiento[] {
  const procedimientos = consultas
    .filter((c) => c.procedimientos.length > 0)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))

  const grupos = new Map<number, GrupoProcedimiento>(
    procedimientos.map((c) => [
      c.id,
      {
        clave: `consulta-${c.id}`,
        consulta: c,
        titulo: [...new Set(c.procedimientos.map((p) => p.producto))].join(' · '),
        antes: null,
        revaloraciones: [],
        revaloracion: null,
      },
    ]),
  )
  const sueltas: SesionFoto[] = []

  for (const s of [...sesiones].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    const ligada = procedimientos.find((c) => s.nota_id !== null && c.id === s.nota_id)
    if (ligada) {
      const g = grupos.get(ligada.id)!
      if (!g.antes) g.antes = s
      else g.revaloraciones.push(s)
      continue
    }
    const anterior = [...procedimientos].reverse().find((c) => dia(c.fecha) <= dia(s.fecha))
    if (!anterior) {
      sueltas.push(s)
      continue
    }
    const g = grupos.get(anterior.id)!
    if (!g.antes && dia(anterior.fecha) === dia(s.fecha)) g.antes = s
    else g.revaloraciones.push(s)
  }

  for (const g of grupos.values()) {
    const fechaProc = new Date(g.consulta!.fecha)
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

// ---------- Filtros de la galería ----------

export type FiltroEstado = 'todos' | 'falta' | 'proxima' | 'completo'

export function estadoDe(g: GrupoProcedimiento): Exclude<FiltroEstado, 'todos'> | null {
  switch (g.revaloracion?.estado) {
    case 'vencida':
      return 'falta'
    case 'pendiente':
      return 'proxima'
    case 'hecha':
      return 'completo'
    default:
      return null
  }
}

/** Productos aplicados (toxina, ácido hialurónico, láser…), para los filtros de la galería. */
export const tiposDe = (g: GrupoProcedimiento) => [...new Set(g.consulta?.procedimientos.map((p) => p.producto) ?? [])]

export const anioDe = (g: GrupoProcedimiento) =>
  g.consulta ? new Date(g.consulta.fecha).getFullYear() : null

/** Texto sin acentos y en minúsculas, para buscar "acido" y encontrar "Ácido". */
export const normalizar = (t: string) =>
  t
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** Busca en el nombre del procedimiento, el diagnóstico, la zona y el producto. */
export function coincide(g: GrupoProcedimiento, busqueda: string): boolean {
  const q = normalizar(busqueda.trim())
  if (!q) return true
  const c = g.consulta
  const texto = [g.titulo, c?.diagnostico, ...(c?.procedimientos.flatMap((p) => [p.zona, p.producto]) ?? [])].join(' ')
  return normalizar(texto).includes(q)
}

/** Las revaloraciones vencidas primero; después, del más reciente al más antiguo; las sesiones sueltas al final. */
export function ordenar(grupos: GrupoProcedimiento[]): GrupoProcedimiento[] {
  const peso = (g: GrupoProcedimiento) => (!g.consulta ? 2 : g.revaloracion?.estado === 'vencida' ? 0 : 1)
  return [...grupos].sort(
    (a, b) => peso(a) - peso(b) || (b.consulta?.fecha ?? '').localeCompare(a.consulta?.fecha ?? ''),
  )
}
