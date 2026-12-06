import { useEffect } from 'react'
import { useBlocker } from 'react-router'
import type { Tratamiento } from '@/features/consentimientos/tipos'

/**
 * Sesión del modo captura (issue #28). Vive en sessionStorage, nunca en la URL:
 * el paciente tiene la tablet y no debe poder ver ni cambiar el sesion_id.
 * - `etapa = 'firmas'`: el paciente salió a firmar la carta y la autorización; cuando la
 *   autorización regresa a /captura/:id, la pantalla sabe que ya terminó y muestra la salida.
 */
export interface SesionCaptura {
  /** '' mientras el paciente nuevo no guarda su primer paso (todavía no existe en el backend). */
  sesionId: string
  tratamiento: Tratamiento | null
  ficha: boolean
  etapa: 'entrega' | 'ficha' | 'firmas'
  /** Solo en la sesión 'nuevo': id del paciente que se dio de alta en esta captura. */
  pacienteId?: number
}

/** `'nuevo'` = captura de un paciente que todavía no existe (botón "Nuevo paciente"). */
export type ClaveCaptura = number | 'nuevo'

const clave = (pacienteId: ClaveCaptura) => `captura:${pacienteId}`

export const sesionCaptura = {
  leer(pacienteId: ClaveCaptura): SesionCaptura | null {
    try {
      const crudo = sessionStorage.getItem(clave(pacienteId))
      return crudo ? (JSON.parse(crudo) as SesionCaptura) : null
    } catch {
      return null
    }
  },
  guardar(pacienteId: ClaveCaptura, sesion: SesionCaptura) {
    sessionStorage.setItem(clave(pacienteId), JSON.stringify(sesion))
  },
  borrar(pacienteId: ClaveCaptura) {
    sessionStorage.removeItem(clave(pacienteId))
  },
  /**
   * Rutas de la captura en curso en esta pestaña (la primera es a donde se regresa), o null si no hay.
   * Mientras el paciente tiene la tablet, RequiereSesion no deja abrir ninguna otra pantalla del sistema,
   * ni siquiera escribiendo la dirección: solo se sale con la contraseña del médico.
   */
  rutasActivas(): string[] | null {
    try {
      for (const k of Object.keys(sessionStorage)) {
        if (!k.startsWith('captura:')) continue
        const id = k.slice('captura:'.length)
        if (id === 'nuevo') {
          const creado = sesionCaptura.leer('nuevo')?.pacienteId
          return creado ? [`/captura/${creado}`, '/captura/nuevo'] : ['/captura/nuevo']
        }
        if (/^\d+$/.test(id)) return [`/captura/${id}`]
      }
    } catch {
      // Sin sessionStorage no hay captura que proteger.
    }
    return null
  },
}

/**
 * Bloquea el botón "Atrás" del navegador mientras el paciente tiene la tablet.
 * Solo se bloquean los POP (Atrás/Adelante); los navigate(..., { replace: true }) del flujo sí pasan.
 */
export function useBloquearAtras() {
  const bloqueo = useBlocker(({ historyAction }) => historyAction === 'POP')
  useEffect(() => {
    if (bloqueo.state === 'blocked') bloqueo.reset()
  }, [bloqueo])
}
