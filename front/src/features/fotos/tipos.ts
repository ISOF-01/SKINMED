/**
 * Fotografías clínicas: los datos son los del backend (lib/esquemas.ts: SesionFoto, Fotografia, SesionFotoIn).
 * Aquí solo quedan las constantes de la interfaz (ángulos y sus textos).
 */
import type { Angulo } from '@/lib/esquemas'

export type { Angulo, Fotografia, SesionFoto, SesionFotoIn as SesionFotoInput } from '@/lib/esquemas'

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
