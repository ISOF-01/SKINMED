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
  sesionId: string
  tratamiento: Tratamiento | null
  ficha: boolean
  etapa: 'entrega' | 'ficha' | 'firmas'
}

const clave = (pacienteId: number) => `captura:${pacienteId}`

export const sesionCaptura = {
  leer(pacienteId: number): SesionCaptura | null {
    try {
      const crudo = sessionStorage.getItem(clave(pacienteId))
      return crudo ? (JSON.parse(crudo) as SesionCaptura) : null
    } catch {
      return null
    }
  },
  guardar(pacienteId: number, sesion: SesionCaptura) {
    sessionStorage.setItem(clave(pacienteId), JSON.stringify(sesion))
  },
  borrar(pacienteId: number) {
    sessionStorage.removeItem(clave(pacienteId))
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
