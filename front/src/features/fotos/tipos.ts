/**
 * Contratos de fotografías clínicas (back/docs/endpoints.md y back/app/schemas.py: SesionFotoOut, FotografiaOut).
 * Nombres en snake_case para coincidir 1:1 con el backend FastAPI.
 */

export type Angulo = 'frente' | 'perfil_derecho' | 'perfil_izquierdo'

export interface Fotografia {
  id: number
  sesion_id: number
  angulo: Angulo
  creado_en: string
  /** Ruta relativa a la API, p. ej. "/fotografias/7/archivo" (requiere sesión iniciada) */
  archivo_url: string
}

export interface SesionFoto {
  id: number
  paciente_id: number
  medico_id: number
  /** Nota de la consulta a la que pertenece la sesión (opcional) */
  nota_id: number | null
  fecha: string
  fotografias: Fotografia[]
}

export interface SesionFotoInput {
  nota_id: number | null
}

/** Los 3 ángulos de cada sesión, en el orden de toma (regla de negocio). */
export const ANGULOS: { valor: Angulo; label: string; corto: string; indicacion: string }[] = [
  { valor: 'frente', label: 'Frente', corto: 'Frente', indicacion: 'Alinea el rostro dentro de la guía' },
  {
    valor: 'perfil_derecho',
    label: 'Perfil derecho',
    corto: 'Perfil der.',
    indicacion: 'Pide al paciente girar a su izquierda →',
  },
  {
    valor: 'perfil_izquierdo',
    label: 'Perfil izquierdo',
    corto: 'Perfil izq.',
    indicacion: '← Pide al paciente girar a su derecha',
  },
]

export const ANGULO_LABEL: Record<Angulo, string> = {
  frente: 'Frente',
  perfil_derecho: 'Perfil derecho',
  perfil_izquierdo: 'Perfil izquierdo',
}

export const ANGULO_CORTO: Record<Angulo, string> = {
  frente: 'Frente',
  perfil_derecho: 'Perfil der.',
  perfil_izquierdo: 'Perfil izq.',
}

/**
 * Autorización de fotografías más reciente del paciente (módulo consentimientos).
 * Solo 'autorizada' permite tomar fotos: un "No", una respuesta que el servidor no guardó
 * o la falta de firma bloquean la captura.
 */
export type EstadoAutorizacion =
  | { estado: 'autorizada'; firmado_en: string }
  | { estado: 'rechazada'; firmado_en: string }
  | { estado: 'sin-respuesta'; firmado_en: string }
  | { estado: 'sin-firma' }
