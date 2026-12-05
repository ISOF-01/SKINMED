import * as React from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean
  /** Clases del contenedor (ancho, márgenes); `className` es para el <select>. */
  contenedor?: string
}

/**
 * Select nativo con la flecha de la guía. La flecha del navegador se quita (appearance-none) y se dibuja
 * un ícono con su propio espacio a la derecha (pr-10), para que nunca toque el borde ni se encime al texto.
 */
export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, contenedor, invalid, children, ...props }, ref) => (
    <div className={cn('relative', contenedor)}>
      <select
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(
          'h-11 w-full appearance-none truncate rounded-md border border-gris-300 bg-blanco pl-3 pr-10 text-sm text-gris-900',
          'focus:border-azul-600 focus:outline-none focus:ring-2 focus:ring-azul-100',
          'disabled:cursor-not-allowed disabled:bg-gris-100 disabled:text-gris-500 aria-invalid:border-error',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-gris-500"
      />
    </div>
  ),
)
Select.displayName = 'Select'
