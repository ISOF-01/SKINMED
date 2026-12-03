export interface Paciente {
  id: number
  folio: string
  fecha_registro: string
  nombre: string
  apellidos: string
  fecha_nacimiento: string | null
  sexo: 'F' | 'M' | 'O' | null
  telefono: string | null
  correo: string | null
  domicilio: string | null
  ocupacion: string | null
  estado_civil: string | null
  contacto_emergencia: string | null
  alergias: string | null
  activo: boolean
  proxima_revaloracion?: string | null
}

export interface PacienteInput {
  nombre: string
  apellidos: string
  fecha_nacimiento?: string | null
  sexo?: 'F' | 'M' | 'O' | null
  telefono?: string | null
  correo?: string | null
  domicilio?: string | null
  ocupacion?: string | null
  estado_civil?: string | null
  contacto_emergencia?: string | null
  alergias?: string | null
}
