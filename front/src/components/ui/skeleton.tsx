import { cn } from '@/lib/utils'

/**
 * Bloque gris animado con la forma del contenido que va a llegar. Se usa en lugar de un spinner cuando se
 * sabe qué se va a mostrar (tarjetas, filas, formularios): el resto de la pantalla no se mueve al cargar.
 */
export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div aria-hidden style={style} className={cn('animate-pulse rounded-md bg-gris-100', className)} />
}

/** Contenedor accesible: el lector de pantalla anuncia la carga una sola vez, no cada bloque. */
export function Esqueleto({ texto, className, children }: { texto: string; className?: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={className}>
      <span className="sr-only">{texto}</span>
      {children}
    </div>
  )
}

/** Renglones de texto de largo variable (el último más corto, como un párrafo real). */
export function SkeletonTexto({ lineas = 3, className }: { lineas?: number; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {Array.from({ length: lineas }, (_, i) => (
        <Skeleton key={i} className={cn('h-3.5', i === lineas - 1 && lineas > 1 ? 'w-3/5' : 'w-full')} />
      ))}
    </div>
  )
}
