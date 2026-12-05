import { useCallback, useEffect, useMemo, useState } from 'react'

export type AsyncState<T> =
  /** `anterior`: lo último que se cargó, para seguir mostrándolo mientras se recarga (búsquedas, filtros). */
  | { status: 'loading'; anterior?: T }
  | { status: 'error'; error: Error }
  | { status: 'ok'; data: T }

/** Ejecuta una carga al montar (y cuando cambian las dependencias); expone recargar(). */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): AsyncState<T> & { recargar: () => void } {
  const [state, setState] = useState<AsyncState<T>>({ status: 'loading' })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let vivo = true
    setState((previo) => ({
      status: 'loading',
      anterior: previo.status === 'ok' ? previo.data : previo.status === 'loading' ? previo.anterior : undefined,
    }))
    fn()
      .then((data) => vivo && setState({ status: 'ok', data }))
      .catch((error: Error) => vivo && setState({ status: 'error', error }))
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])

  const recargar = useCallback(() => setTick((t) => t + 1), [])
  // Memorizado: el objeto solo cambia cuando cambia el estado (seguro como dependencia de efectos).
  return useMemo(() => ({ ...state, recargar }), [state, recargar])
}
