import type { Paciente, PacienteInput } from './tipos'

const PACIENTE_PRUEBA: Paciente = {
  id: 142,
  folio: 'EXP-2026-0142',
  fecha_registro: '2026-11-16T17:05:00Z',
  nombre: 'María Fernanda',
  apellidos: 'López Ruiz',
  fecha_nacimiento: '1992-03-08',
  sexo: 'F',
  telefono: '667 123 4567',
  correo: 'mafer.lopez@correo.com',
  domicilio: null,
  ocupacion: null,
  estado_civil: null,
  contacto_emergencia: null,
  alergias: 'Penicilina, látex',
  activo: true,
  proxima_revaloracion: '2026-12-15',
}

const espera = <T>(valor: T, ms = 250) =>
  new Promise<T>((resolve) => setTimeout(() => resolve(structuredClone(valor)), ms))

export async function listar(): Promise<Paciente[]> {
  return espera([PACIENTE_PRUEBA])
}

export async function crear(_datos: PacienteInput): Promise<Paciente> {
  return espera(PACIENTE_PRUEBA)
}
