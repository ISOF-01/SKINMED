import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { Fotografia, SesionFoto } from '@/features/fotos/tipos'
import { ANGULOS } from '@/features/fotos/tipos'
import type { GrupoProcedimiento } from '@/features/fotos/agrupar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card } from '@/components/ui/card'
import { formatFecha, formatHora } from '@/lib/utils'
import { Miniatura } from './Miniatura'

export const fotosEnOrden = (s: SesionFoto): Fotografia[] =>
  ANGULOS.map((a) => s.fotografias.find((f) => f.angulo === a.valor)).filter((f): f is Fotografia => Boolean(f))

const enlace = '-mr-2 inline-flex min-h-11 items-center px-2 text-sm font-semibold text-azul-600 hover:underline'

/** Etiqueta del estado de la revaloración de un procedimiento */
export function BadgeRevaloracion({ grupo }: { grupo: GrupoProcedimiento }) {
  const r = grupo.revaloracion
  if (!r) return null
  if (r.estado === 'hecha') return <Badge variant="exito">Revaloración hecha</Badge>
  if (r.estado === 'pendiente') return <Badge variant="info">Revaloración el {formatFecha(r.fecha)}</Badge>
  return <Badge variant="aviso">Falta revaloración</Badge>
}

function Etapa({
  titulo,
  detalle,
  sesion,
  onAbrir,
}: {
  titulo: string
  detalle: string
  sesion: SesionFoto
  onAbrir: (f: Fotografia) => void
}) {
  const fotos = fotosEnOrden(sesion)
  return (
    <section>
      <p className="mb-2 text-sm">
        <span className="text-xs font-semibold uppercase tracking-wide text-gris-700">{titulo}</span>
        <span className="text-gris-500"> · {detalle}</span>
      </p>
      <div className="grid grid-cols-3 gap-3">
        {fotos.map((f) => (
          <Miniatura key={f.id} foto={f} onAbrir={() => onAbrir(f)} />
        ))}
      </div>
      {fotos.length < 3 && <p className="mt-2 text-xs text-aviso">Sesión incompleta: {fotos.length} de 3 ángulos.</p>}
    </section>
  )
}

function Hueco({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-md border border-dashed border-gris-300 bg-gris-50 p-4 text-sm text-gris-700">{children}</div>
  )
}

/** Un procedimiento con sus fotos de antes y de revaloración, y si falta la revaloración. */
export function ProcedimientoCard({
  grupo,
  pacienteId,
  folio,
  onAbrir,
}: {
  grupo: GrupoProcedimiento
  pacienteId: number
  folio: string
  onAbrir: (f: Fotografia) => void
}) {
  const { consulta, antes, revaloraciones, revaloracion } = grupo
  const captura = `/pacientes/${pacienteId}/fotos/captura`
  const ultima = revaloraciones[revaloraciones.length - 1]

  return (
    <Card>
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-xl font-semibold">{grupo.titulo}</h3>
          {consulta && (
            <p className="mt-1 text-sm text-gris-500">
              <span className="font-mono">{formatFecha(consulta.fecha_hora)}</span> · {consulta.motivo}
            </p>
          )}
        </div>
        <span className="shrink-0">
          <BadgeRevaloracion grupo={grupo} />
        </span>
      </header>

      <div className="mt-4 flex flex-col gap-5">
        {consulta &&
          (antes ? (
            <Etapa
              titulo="Antes"
              detalle={`${formatFecha(antes.fecha)} ${formatHora(antes.fecha)}`}
              sesion={antes}
              onAbrir={onAbrir}
            />
          ) : (
            <Hueco>No hay fotos de antes de este procedimiento.</Hueco>
          ))}

        {revaloraciones.map((s, i) => (
          <Etapa
            key={s.id}
            titulo={consulta ? (i === 0 ? 'Revaloración' : `Seguimiento ${i + 1}`) : 'Sesión'}
            detalle={
              consulta
                ? `${formatFecha(s.fecha)} · ${Math.round((Date.parse(s.fecha) - Date.parse(consulta.fecha_hora)) / 86_400_000)} días después`
                : `${formatFecha(s.fecha)} ${formatHora(s.fecha)}`
            }
            sesion={s}
            onAbrir={onAbrir}
          />
        ))}

        {revaloracion?.estado === 'pendiente' && (
          <Hueco>
            <span className="font-semibold">Revaloración pendiente.</span> Toca el{' '}
            <span className="font-mono">{formatFecha(revaloracion.fecha)}</span>
            {revaloracion.faltan === 0 ? ' (hoy)' : ` (en ${revaloracion.faltan} días)`}. Toma los mismos 3 ángulos
            con la misma luz.
          </Hueco>
        )}
        {revaloracion?.estado === 'vencida' && (
          <Callout
            tipo="aviso"
            titulo="Falta la revaloración"
            accion={
              <Button variant="outline" size="sm" asChild>
                <Link to={captura}>Tomar fotos</Link>
              </Button>
            }
          >
            Debía tomarse el <span className="font-mono">{formatFecha(revaloracion.fecha)}</span>, hace{' '}
            {revaloracion.atraso} {revaloracion.atraso === 1 ? 'día' : 'días'}. Sin ella no se puede comparar el
            resultado.
          </Callout>
        )}
      </div>

      <footer className="mt-4 flex items-center justify-between gap-3 border-t border-gris-100 pt-3">
        <p className="text-sm text-gris-500">
          Folio <span className="font-mono">{folio}</span>
        </p>
        {antes && ultima && (
          <Link to={`/pacientes/${pacienteId}/fotos/comparar?antes=${antes.id}&despues=${ultima.id}`} className={enlace}>
            Comparar antes y después
          </Link>
        )}
      </footer>
    </Card>
  )
}
