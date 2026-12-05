import type { ReactNode } from 'react'
import { Check, Lock } from 'lucide-react'
import { cn } from '@/lib/utils'

export const PASOS = ['Datos generales', 'Antecedentes', 'Firma y entrega'] as const

/** Indicador de pasos de la ficha (Figma 135:542). `actual` empieza en 0; con `actual = PASOS.length` todos quedan hechos. */
export function IndicadorPasos({ actual, className }: { actual: number; className?: string }) {
  return (
    <ol aria-label="Pasos de la ficha" className={cn('flex items-center gap-3', className)}>
      {PASOS.map((paso, i) => {
        const hecho = i < actual
        const activo = i === actual
        return (
          <li key={paso} className="flex items-center gap-3" aria-current={activo ? 'step' : undefined}>
            {i > 0 && <span className="hidden h-px w-10 bg-gris-300 sm:block" aria-hidden />}
            <span
              className={cn(
                'flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
                hecho && 'bg-exito text-blanco',
                activo && 'bg-azul-600 text-blanco',
                !hecho && !activo && 'bg-gris-100 text-gris-700',
              )}
            >
              {hecho ? <Check className="size-4" aria-label="Hecho" /> : i + 1}
            </span>
            <span className={cn('text-sm', activo ? 'font-semibold text-gris-900' : 'text-gris-500', 'portrait:max-md:sr-only')}>
              {paso}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/**
 * Marco del modo captura: pantalla completa, sin menú ni enlaces al resto del sistema.
 * Encabezado con logo, pasos (opcional) y chip "Modo captura"; pie siempre visible.
 */
export function MarcoCaptura({
  paso,
  pie,
  children,
}: {
  /** Paso de la ficha que se marca en el encabezado; null = sin indicador. */
  paso: number | null
  pie: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex h-dvh flex-col bg-gris-50 text-gris-900">
      <header className="flex h-18 shrink-0 items-center justify-between gap-4 px-8 portrait:px-6">
        <span className="font-display text-lg font-bold">
          SKIN<span className="text-rosa-700">MED</span>
        </span>
        {paso !== null && <IndicadorPasos actual={paso} />}
        <span className="rounded-full bg-azul-50 px-3 py-1 text-xs font-semibold text-azul-700">Modo captura</span>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto px-8 pb-6 portrait:px-6">{children}</main>
      <footer className="flex min-h-14 shrink-0 items-center gap-4 border-t border-gris-100 bg-blanco px-8 py-3 portrait:px-6">
        {pie}
      </footer>
    </div>
  )
}

/** Pie de las pantallas sin botones: el candado recuerda que el menú está bloqueado. */
export function PieBloqueo({ texto, extra }: { texto: string; extra?: ReactNode }) {
  return (
    <>
      <p className="flex items-center gap-2 text-sm text-gris-500">
        <Lock className="size-4 shrink-0" aria-hidden /> {texto}
      </p>
      {extra && <span className="ml-auto font-mono text-sm text-gris-700">{extra}</span>}
    </>
  )
}
