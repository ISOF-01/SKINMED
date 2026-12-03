import { Fragment } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * Botón "Volver" + ruta de la pantalla.
 * Volver sube un nivel en la ruta (el último elemento con enlace): del expediente a Pacientes,
 * de Historia clínica o Captura de fotos al expediente. Así no depende de por dónde se llegó.
 * Si la ruta no tiene enlaces, regresa a la pantalla anterior (o a Inicio si se abrió el enlace directo).
 */
export function Breadcrumb({ items, className }: { items: { label: string; to?: string }[]; className?: string }) {
  const navigate = useNavigate()
  // Sin pantalla anterior en el historial (se abrió el enlace directo), vuelve al inicio.
  const hayAnterior = useLocation().key !== 'default'
  const nivelAnterior = [...items].reverse().find((it) => it.to)?.to
  const volver = () => {
    if (nivelAnterior) navigate(nivelAnterior)
    else if (hayAnterior) navigate(-1)
    else navigate('/')
  }
  return (
    <div className={cn('mb-5 flex flex-wrap items-center gap-4', className)}>
      <Button variant="outline" onClick={volver}>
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
