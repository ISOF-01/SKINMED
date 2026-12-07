import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { cache } from './cache'

export type AsyncState<T> =
  /** `anterior`: lo último que se cargó, para seguir mostrándolo mientras se recarga (búsquedas, filtros). */
  | { status: 'loading'; anterior?: T }
  | { status: 'error'; error: Error }
  | { status: 'ok'; data: T }

/**
 * Ejecuta una carga al montar (y cuando cambian las dependencias); expone recargar().
 * Las peticiones GET pasan por la caché (lib/cache.ts): si un dato que usa esta carga cambia al revalidarse en
 * segundo plano, se vuelve a ejecutar sin mostrar "cargando" (la pantalla se actualiza sola, sin parpadeo).
 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): AsyncState<T> & { recargar: () => void } {
  const [state, setState] = useState<AsyncState<T>>({ status: 'loading' })
  const [tick, setTick] = useState(0)
  const rutas = useRef<Set<string>>(new Set())
  const ultima = useRef(fn)
  ultima.current = fn

  useEffect(() => {
    let vivo = true
    setState((previo) => ({
      status: 'loading',
      anterior: previo.status === 'ok' ? previo.data : previo.status === 'loading' ? previo.anterior : undefined,
    }))
    const { resultado, rutas: usadas } = cache.recolectar(fn)
    rutas.current = usadas
    resultado
      .then((data) => vivo && setState({ status: 'ok', data }))
      .catch((error: Error) => vivo && setState({ status: 'error', error }))

    // Revalidación en segundo plano: solo se repite si cambió algo que esta carga pidió.
    const dejarDeOir = cache.alCambiar((ruta) => {
      if (!rutas.current.has(ruta)) return
      const otra = cache.recolectar(ultima.current)
      rutas.current = otra.rutas
      otra.resultado.then((data) => vivo && setState({ status: 'ok', data })).catch(() => {})
    })
    return () => {
      vivo = false
      dejarDeOir()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])

  // Recargar siempre trae datos nuevos del backend: se olvida la copia de lo que esta carga pidió.
  const recargar = useCallback(() => {
    rutas.current.forEach((ruta) => cache.olvidar(ruta))
    setTick((t) => t + 1)
  }, [])
  // Memorizado: el objeto solo cambia cuando cambia el estado (seguro como dependencia de efectos).
  return useMemo(() => ({ ...state, recargar }), [state, recargar])
}
