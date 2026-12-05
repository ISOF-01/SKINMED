import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ChevronDown } from 'lucide-react'
import type { Fotografia, SesionFoto } from '@/features/fotos/tipos'
import { ANGULOS } from '@/features/fotos/tipos'
import type { GrupoProcedimiento } from '@/features/fotos/agrupar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card } from '@/components/ui/card'
import { cn, formatFecha, formatHora } from '@/lib/utils'
import { FotoImagen } from './FotoImagen'
import { Miniatura } from './Miniatura'

export const fotosEnOrden = (s: SesionFoto): Fotografia[] =>
  ANGULOS.map((a) => s.fotografias.find((f) => f.angulo === a.valor)).filter((f): f is Fotografia => Boolean(f))

/** Unidades como las guarda el backend (Nueva consulta) → texto corto. */
const UNIDAD: Record<string, string> = { U: 'U', ml: 'ml', sesion: 'sesión', sesiones: 'sesiones' }

/** Comparación (pantalla de Mirtha) con el antes y la última revaloración ya elegidos, de frente. */
export const enlaceComparar = (pacienteId: number, antesId: number, despuesId: number) =>
  `/pacientes/${pacienteId}/fotos/comparar?angulo=frente&antes=${antesId}&despues=${despuesId}`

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
  abierto,
  onAlternar,
  onAbrir,
}: {
  grupo: GrupoProcedimiento
  pacienteId: number
  folio: string
  abierto: boolean
  onAlternar: () => void
  onAbrir: (f: Fotografia) => void
}) {
  const { consulta, antes, revaloraciones, revaloracion } = grupo
  const captura = `/pacientes/${pacienteId}/fotos/captura`
  const ultima = revaloraciones[revaloraciones.length - 1]
  const frenteAntes = antes?.fotografias.find((f) => f.angulo === 'frente')
  const frenteDespues = ultima?.fotografias.find((f) => f.angulo === 'frente')
  const panel = `procedimiento-${grupo.clave}`

  return (
    <Card className="p-0">
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={panel}
        onClick={onAlternar}
        className="flex w-full items-center gap-4 rounded-lg p-4 text-left hover:bg-gris-50 md:px-6"
      >
        <span className="flex shrink-0 items-center gap-1" aria-hidden>
          {[frenteAntes, frenteDespues].map((f, i) => (
            <span
              key={i}
              className={cn(
                'h-14 w-11 overflow-hidden rounded-sm',
                f ? 'bg-rosa-50' : 'border border-dashed border-gris-300 bg-gris-50',
              )}
            >
              {f && <FotoImagen foto={f} alt="" />}
            </span>
          ))}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg font-semibold">{grupo.titulo}</span>
          {consulta ? (
            <span className="block truncate text-sm text-gris-500">
              <span className="font-mono">{formatFecha(consulta.fecha)}</span>
              {consulta.diagnostico && <> · {consulta.diagnostico}</>}
            </span>
          ) : (
            <span className="block text-sm text-gris-500">{revaloraciones.length} sesiones sin consulta ligada</span>
          )}
        </span>
        <span className="hidden shrink-0 sm:block">
          <BadgeRevaloracion grupo={grupo} />
        </span>
        <ChevronDown
          className={cn('size-5 shrink-0 text-gris-500 transition-transform', abierto && 'rotate-180')}
          aria-hidden
        />
      </button>

      {abierto && (
      <div id={panel} className="border-t border-gris-100 px-4 pb-4 md:px-6">
      <div className="mt-4 sm:hidden">
        <BadgeRevaloracion grupo={grupo} />
      </div>
      <div className="mt-4 flex flex-col gap-5">
        {consulta && consulta.procedimientos.length > 0 && (
          <ul aria-label="Procedimientos aplicados" className="flex flex-col gap-2">
            {consulta.procedimientos.map((p) => (
              <li key={p.id} className="rounded-md bg-gris-50 px-3 py-2 text-sm">
                <span className="font-semibold">{p.producto}</span>
                <span className="text-gris-700">
                  {' '}
                  · {p.zona} · <span className="font-mono">{p.cantidad} {UNIDAD[p.unidad] ?? p.unidad}</span>
                </span>
                {p.observaciones && <span className="block text-gris-500">{p.observaciones}</span>}
              </li>
            ))}
          </ul>
        )}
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
                ? `${formatFecha(s.fecha)} · ${Math.round((Date.parse(s.fecha) - Date.parse(consulta.fecha)) / 86_400_000)} días después`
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
          <Link to={enlaceComparar(pacienteId, antes.id, ultima.id)} className={enlace}>
            Comparar antes y después
          </Link>
        )}
      </footer>
      </div>
      )}
    </Card>
  )
}
