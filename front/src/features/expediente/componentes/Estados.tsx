import type { ReactNode } from 'react'
import { Loader2, SearchX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Esqueleto, Skeleton, SkeletonTexto } from '@/components/ui/skeleton'
import { pacienteEnCache } from '@/lib/backend'
import { Breadcrumb } from './Breadcrumb'
import { ExpedienteTabs } from './ExpedienteTabs'
import { PacienteHeader } from './PacienteHeader'

/**
 * Spinner: solo para pantallas completas sin estructura que adelantar (modo captura, firma en la tablet)
 * o para una acción en curso. Si se sabe qué se va a mostrar, usa un Skeleton.
 */
export function Cargando({ texto = 'Cargando expediente…' }: { texto?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-24 text-sm text-gris-500">
      <Loader2 className="size-5 animate-spin" aria-hidden /> {texto}
    </div>
  )
}

export function ErrorCarga({ error, onReintentar }: { error: Error; onReintentar: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-24 text-center">
      <SearchX className="size-10 text-gris-300" aria-hidden />
      <p className="font-display text-lg font-semibold">No se pudo cargar la información</p>
      <p className="text-sm text-gris-500">{error.message}</p>
      <Button variant="outline" onClick={onReintentar}>
        Reintentar
      </Button>
    </div>
  )
}

// ---------- Skeletons del expediente ----------

/** Tarjeta con título y renglones. */
export function SkeletonTarjeta({ lineas = 3, className }: { lineas?: number; className?: string }) {
  return (
    <Card className={className}>
      <Skeleton className="mb-5 h-6 w-2/5" />
      <SkeletonTexto lineas={lineas} />
    </Card>
  )
}

/** Lista de renglones con un círculo o ícono a la izquierda y una etiqueta a la derecha. */
export function SkeletonLista({ filas = 4, className }: { filas?: number; className?: string }) {
  return (
    <Card className={className}>
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} className="flex items-center gap-3 border-b border-gris-100 py-3.5 last:border-0">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <div className="flex-1">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="mt-2 h-3 w-1/3" />
          </div>
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
      ))}
    </Card>
  )
}

/** Formulario: etiquetas y campos en una cuadrícula. */
export function SkeletonFormulario({ campos = 6, columnas = 2, className }: { campos?: number; columnas?: 2 | 3; className?: string }) {
  return (
    <Card className={className}>
      <Skeleton className="mb-5 h-6 w-1/3" />
      <div className={columnas === 3 ? 'grid grid-cols-1 gap-4 sm:grid-cols-3' : 'grid grid-cols-1 gap-4 sm:grid-cols-2'}>
        {Array.from({ length: campos }, (_, i) => (
          <div key={i}>
            <Skeleton className="mb-2 h-3.5 w-24" />
            <Skeleton className="h-11 w-full" />
          </div>
        ))}
      </div>
    </Card>
  )
}

/** Contenido típico de una pestaña: columna ancha de tarjetas y columna angosta. */
export function SkeletonDosColumnas() {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-6">
        <SkeletonTarjeta lineas={4} />
        <SkeletonTarjeta lineas={5} />
      </div>
      <div className="flex flex-col gap-6">
        <SkeletonTarjeta lineas={2} />
        <SkeletonTarjeta lineas={3} />
      </div>
    </div>
  )
}

function SkeletonEncabezado() {
  return (
    <Card className="flex items-start gap-5">
      <Skeleton className="size-14 shrink-0 rounded-full" />
      <div className="flex-1">
        <Skeleton className="h-8 w-2/5" />
        <Skeleton className="mt-2 h-4 w-28" />
        <Skeleton className="mt-3 h-4 w-3/5" />
      </div>
    </Card>
  )
}

/**
 * Carga de una pestaña del expediente. El encabezado y las pestañas no desaparecen: si el paciente ya se
 * cargó antes (otra pestaña), se dibuja tal cual; si no, con su skeleton. Solo el contenido es skeleton.
 */
export function EsqueletoExpediente({
  pacienteId,
  seccion,
  texto = 'Cargando expediente…',
  children = <SkeletonDosColumnas />,
}: {
  pacienteId: number
  /** Último elemento de la ruta ("Historia clínica"); sin él la ruta termina en el folio. */
  seccion?: string
  texto?: string
  children?: ReactNode
}) {
  const paciente = pacienteEnCache(pacienteId)
  return (
    <Esqueleto texto={texto}>
      {paciente ? (
        <>
          <Breadcrumb
            items={[
              { label: 'Pacientes', to: '/pacientes' },
              seccion ? { label: paciente.folio, to: `/pacientes/${pacienteId}` } : { label: paciente.folio },
              ...(seccion ? [{ label: seccion }] : []),
            ]}
          />
          <PacienteHeader paciente={paciente} />
        </>
      ) : (
        <>
          <Skeleton className="mb-4 h-11 w-64" />
          <SkeletonEncabezado />
        </>
      )}
      <ExpedienteTabs pacienteId={pacienteId} />
      <div className="mt-6">{children}</div>
    </Esqueleto>
  )
}
