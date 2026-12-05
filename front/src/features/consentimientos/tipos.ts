/**
 * Consentimientos: los datos son los del backend (lib/esquemas.ts: Consentimiento, ConsentimientoIn).
 * Aquí solo quedan tipos de la interfaz (catálogo de cartas y estado de la firma en pantalla).
 */
import type { Consentimiento, RespuestaConsentimiento, TipoConsentimiento } from '@/lib/esquemas'

export type Respuesta = RespuestaConsentimiento
export type TipoCarta = TipoConsentimiento
/** Cartas del catálogo (cartas.ts). Al backend se envía el nombre del procedimiento en `tratamiento`. */
export type Tratamiento = 'botox' | 'relleno' | 'laser' | 'otro'
export type CartaFirmada = Consentimiento

/** Estado de la firma en pantalla: solo "confirmada" permite enviar. */
export type Firma =
  | { estado: 'vacia' }
  | { estado: 'trazo' }
  | { estado: 'confirmada'; imagen: string; confirmadaEn: string }

/** Título de la carta para mostrarla en listas. */
export const tituloDe = (c: Consentimiento) =>
  c.tipo === 'fotografia'
    ? 'Autorización de fotografías'
    : c.tipo === 'ficha'
      ? 'Declaración de veracidad · Ficha'
      : `Consentimiento informado · ${c.tratamiento ?? 'Tratamiento'}`
