import type { EventoBitacora } from '@/lib/esquemas'

/** Textos de la bitácora (pantalla Bitácora y pestaña Actividad del expediente). */
export const ACCIONES: Record<EventoBitacora['accion'], string> = { consulta: 'Consultó', alta: 'Agregó', modificacion: 'Modificó' }

export const NOMBRES_TABLA: ReadonlyMap<string, string> = new Map([
  ['notas_evolucion', 'Nota de evolución'],
  ['sesiones_foto', 'Sesión de fotos'],
  ['historias_clinicas', 'Historia clínica'],
  ['fotografias', 'Fotografía'],
  ['consentimientos', 'Consentimiento'],
  ['pacientes', 'Paciente'],
  ['citas', 'Cita'],
  ['usuarios', 'Usuario'],
])

export const nombreTabla = (tabla: string) => NOMBRES_TABLA.get(tabla) ?? tabla.replaceAll('_', ' ')
