// Los pacientes son los del backend (lib/esquemas.ts). No se definen tipos propios.
export type { PacienteListItem as Paciente, PacienteIn as PacienteInput } from '@/lib/esquemas'
import type { PacienteIn } from '@/lib/esquemas'

export type GrupoSanguineo = NonNullable<PacienteIn['grupo_sanguineo']>
export const GRUPOS_SANGUINEOS: GrupoSanguineo[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
export const ESCOLARIDADES = ['Ninguna', 'Primaria', 'Secundaria', 'Preparatoria o bachillerato', 'Carrera técnica', 'Licenciatura', 'Posgrado']
/** Entidades federativas (formato en papel: "Entidad"). */
export const ENTIDADES = [
  'Aguascalientes', 'Baja California', 'Baja California Sur', 'Campeche', 'Chiapas', 'Chihuahua', 'Ciudad de México',
  'Coahuila', 'Colima', 'Durango', 'Estado de México', 'Guanajuato', 'Guerrero', 'Hidalgo', 'Jalisco', 'Michoacán',
  'Morelos', 'Nayarit', 'Nuevo León', 'Oaxaca', 'Puebla', 'Querétaro', 'Quintana Roo', 'San Luis Potosí', 'Sinaloa',
  'Sonora', 'Tabasco', 'Tamaulipas', 'Tlaxcala', 'Veracruz', 'Yucatán', 'Zacatecas', 'Extranjero',
]
