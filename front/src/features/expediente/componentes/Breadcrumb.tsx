import { Fragment } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** Botón "Volver" + ruta de la pantalla. Volver regresa a la pantalla anterior, sea cual sea. */
export function Breadcrumb({ items, className }: { items: { label: string; to?: string }[]; className?: string }) {
  const navigate = useNavigate()
  // Sin pantalla anterior en el historial (se abrió el enlace directo), vuelve al inicio.
  const hayAnterior = useLocation().key !== 'default'
  return (
    <div className={cn('mb-5 flex flex-wrap items-center gap-4', className)}>
      <Button variant="outline" onClick={() => (hayAnterior ? navigate(-1) : navigate('/'))}>
        <ArrowLeft aria-hidden /> Volver
      </Button>
      <nav aria-label="Ruta" className="text-sm text-gris-700">
        {items.map((it, i) => (
          <Fragment key={it.label}>
            {i > 0 && <span className="mx-1.5 text-gris-500">/</span>}
            {it.to ? (
              <Link to={it.to} className="text-azul-600 hover:underline">
                {it.label}
              </Link>
            ) : (
              <span aria-current="page">{it.label}</span>
            )}
          </Fragment>
        ))}
      </nav>
    </div>
  )
}
