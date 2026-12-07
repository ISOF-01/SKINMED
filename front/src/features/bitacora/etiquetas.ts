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

/** Nombres de los campos como los ve el médico en las pantallas ("temperatura_c" → "temperatura"). */
const NOMBRES_CAMPO: Record<string, string> = {
  activo: 'activo', alergias: 'alergias', apellidos: 'apellidos', nombre: 'nombre', correo: 'correo',
  telefono: 'teléfono', domicilio: 'domicilio', contacto_emergencia: 'contacto de emergencia', sexo: 'sexo',
  fecha_nacimiento: 'fecha de nacimiento', lugar_nacimiento: 'lugar de nacimiento', entidad: 'entidad',
  estado_civil: 'estado civil', escolaridad: 'escolaridad', ocupacion: 'ocupación', grupo_sanguineo: 'grupo sanguíneo',
  heredofamiliares: 'antecedentes familiares', antecedentes_heredofamiliares: 'antecedentes familiares',
  patologicos: 'antecedentes patológicos', antecedentes_patologicos: 'antecedentes patológicos',
  no_patologicos: 'antecedentes no patológicos', antecedentes_no_patologicos: 'antecedentes no patológicos',
  gineco_obstetricos: 'gineco-obstétricos', antecedentes_gineco_obstetricos: 'gineco-obstétricos',
  padecimiento_actual: 'padecimiento actual', peso_kg: 'peso', talla_cm: 'talla',
  presion_arterial: 'tensión arterial', presion_arterial_derecha: 'tensión arterial (brazo derecho)',
  presion_arterial_izquierda: 'tensión arterial (brazo izquierdo)', frecuencia_cardiaca: 'frecuencia cardiaca',
  frecuencia_respiratoria: 'frecuencia respiratoria', temperatura_c: 'temperatura', fototipo: 'fototipo',
  tipo_piel: 'tipo de piel', exploracion_fisica: 'exploración de la zona', exploracion_sistemas: 'exploración por sistemas',
  diagnostico: 'diagnóstico', plan_tratamiento: 'plan de tratamiento', pronostico: 'pronóstico',
  fecha_hora: 'fecha y hora', tipo: 'tipo', estado: 'estado', notas: 'notas', recordatorio_enviado: 'recordatorio',
  cedula_profesional: 'cédula profesional', especialidad: 'especialidad', rol: 'rol', 'contraseña': 'contraseña',
}

/** "Cambió: diagnóstico, peso", sin repetir (el texto libre y el estructurado de un antecedente son lo mismo). */
export function camposLegibles(campos: string[]): string {
  return [...new Set(campos.map((c) => NOMBRES_CAMPO[c] ?? c.replaceAll('_', ' ')))].join(', ')
}

/** Detalle de un renglón de la bitácora en palabras; null si no hay nada que agregar. */
export function detalleLegible(d: Record<string, unknown> | null | undefined): string | null {
  if (!d) return null
  const partes: string[] = []
  if (Array.isArray(d.campos) && d.campos.length) partes.push(`Cambió: ${camposLegibles(d.campos as string[])}`)
  if (typeof d.motivo === 'string') partes.push(`por ${d.motivo}`)
  if (d.recordatorio === 'automatico') partes.push('recordatorio enviado solo (automático)')
  else if (d.recordatorio === 'manual') partes.push('recordatorio enviado desde la Agenda')
  if (d.pdf) partes.push('Descargó el PDF')
  if (d.modo_captura) partes.push('desde la tablet (modo captura)')
  if (!partes.length) return null
  const texto = partes.join(' · ')
  return texto[0].toUpperCase() + texto.slice(1)
}
