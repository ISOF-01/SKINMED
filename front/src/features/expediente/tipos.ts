/**
 * Expediente clínico: los datos son los del backend (lib/esquemas.ts). No se definen contratos propios.
 * Aquí solo quedan los catálogos de la interfaz y funciones para mostrar datos del paciente.
 */
import type { Paciente } from '@/lib/esquemas'

export type {
  HistoriaClinica,
  HistoriaIn,
  Nota,
  NotaIn,
  Paciente,
  Procedimiento,
  Usuario as Medico,
} from '@/lib/esquemas'

/** Catálogo de procedimientos de la pantalla "Nueva consulta" (el backend guarda el nombre en `producto`). */
export type TipoProcedimiento = 'botox' | 'relleno' | 'laser' | 'otro'
export type Unidad = 'U' | 'ml' | 'sesion'

export const nombreCompleto = (p: Pick<Paciente, 'nombre' | 'apellidos'>) => `${p.nombre} ${p.apellidos}`.trim()

/** Edad cumplida a partir de `fecha_nacimiento` (AAAA-MM-DD); null si no se registró. */
export function edad(fechaNacimiento: string | null, hoy = new Date()): number | null {
  if (!fechaNacimiento) return null
  const [a, m, d] = fechaNacimiento.split('-').map(Number)
  let anios = hoy.getFullYear() - a
  if (hoy.getMonth() + 1 < m || (hoy.getMonth() + 1 === m && hoy.getDate() < d)) anios--
  return anios
}
