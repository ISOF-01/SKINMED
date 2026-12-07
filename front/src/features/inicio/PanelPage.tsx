import { Link } from 'react-router'
import { CalendarDays, CalendarPlus, ClipboardList, Search, UserPlus, type LucideIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorCarga, SkeletonLista } from '@/features/expediente/componentes/Estados'
import { BadgeTipo } from '@/features/citas/componentes'
import { usePacientes } from '@/features/citas/nombres'
import { sesionCaptura } from '@/features/captura/sesionCaptura'
import { backend } from '@/lib/backend'
import { useAsync } from '@/lib/useAsync'
import { diaEnZona, diaLargo, horaEnZona, rangoDias } from '@/lib/zona'
import { formatFecha } from '@/lib/utils'

const saludo = () => {
  const hora = Number(horaEnZona(new Date().toISOString()).slice(0, 2))
  return hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches'
}

/** Panel principal (issue #27): citas de hoy, revaloraciones pendientes y accesos rápidos. */
export function PanelPage() {
  const hoy = diaEnZona()
  const datos = useAsync(
    () =>
      Promise.all([
        backend.auth.yo(),
        backend.citas.listar({ ...rangoDias(hoy), estado: 'programada' }),
        backend.citas.revaloracionesPendientes(),
      ]),
    [hoy],
  )
  const { nombre } = usePacientes()

  if (datos.status === 'loading') return <SkeletonPanel />
  if (datos.status === 'error') return <ErrorCarga error={datos.error} onReintentar={datos.recargar} />
  const [medico, citasHoy, revaloraciones] = datos.data
  const ahora = new Date().toISOString()
  const vencidas = revaloraciones.filter((c) => c.fecha_hora < ahora && diaEnZona(c.fecha_hora) < hoy)

  return (
    <section className="mx-auto flex w-full max-w-[1200px] flex-col gap-6">
      {/* Saludo a la izquierda y accesos rápidos a la derecha (bajan a su propio renglón si no caben). */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">
            {saludo()}, {medico.nombre}
          </h1>
          <p className="text-sm text-gris-500 first-letter:uppercase">{diaLargo(hoy, true)}</p>
        </div>
        <nav aria-label="Accesos rápidos" className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link to="/pacientes">
              <Search aria-hidden /> Buscar paciente
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/citas">
              <CalendarPlus aria-hidden /> Agendar cita
            </Link>
          </Button>
          <Button asChild>
            <Link to="/captura/nuevo" onClick={() => sesionCaptura.borrar('nuevo')}>
              <UserPlus aria-hidden /> Nuevo paciente
            </Link>
          </Button>
        </nav>
      </header>

      <div className="grid grid-cols-2 gap-4">
        <Indicador titulo="Citas de hoy" valor={citasHoy.length} nota="programadas" Icono={CalendarDays} />
        <Indicador
          titulo="Revaloraciones pendientes"
          valor={revaloraciones.length}
          nota={vencidas.length ? `${vencidas.length} ${vencidas.length === 1 ? 'vencida' : 'vencidas'}` : 'ninguna vencida'}
          Icono={ClipboardList}
          alerta={vencidas.length > 0}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 landscape:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <CalendarDays className="size-5 text-azul-600" aria-hidden /> Citas de hoy
            </CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link to="/citas">Ver agenda</Link>
            </Button>
          </div>
          {citasHoy.length === 0 ? (
            <p className="mt-4 text-sm text-gris-500">No hay citas programadas para hoy.</p>
          ) : (
            <ul className="mt-3 divide-y divide-gris-100">
              {citasHoy.map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-3">
                  <span className="w-14 shrink-0 font-mono text-sm">{horaEnZona(c.fecha_hora)}</span>
                  <Link to={`/pacientes/${c.paciente_id}`} className="min-w-0 flex-1 truncate font-semibold hover:text-azul-700">
                    {nombre(c.paciente_id)}
                  </Link>
                  <BadgeTipo tipo={c.tipo} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <CardTitle className="flex items-center gap-2">
            <ClipboardList className="size-5 text-azul-600" aria-hidden /> Revaloraciones pendientes
          </CardTitle>
          {revaloraciones.length === 0 ? (
            <p className="mt-4 text-sm text-gris-500">No hay revaloraciones pendientes.</p>
          ) : (
            <ul className="mt-3 divide-y divide-gris-100">
              {revaloraciones.slice(0, 8).map((c) => {
                const vencida = vencidas.includes(c)
                return (
                  <li key={c.id} className="flex items-center gap-3 py-3">
                    <span className="w-24 shrink-0 font-mono text-sm">{formatFecha(diaEnZona(c.fecha_hora))}</span>
                    <Link to={`/pacientes/${c.paciente_id}/fotos`} className="min-w-0 flex-1 truncate font-semibold hover:text-azul-700">
                      {nombre(c.paciente_id)}
                    </Link>
                    {vencida ? <Badge variant="error">Vencida</Badge> : <Badge variant="aviso">Pendiente</Badge>}
                  </li>
                )
              })}
            </ul>
          )}
          {revaloraciones.length > 8 && (
            <p className="mt-2 text-xs text-gris-500">Y {revaloraciones.length - 8} más en la agenda.</p>
          )}
        </Card>
      </div>
    </section>
  )
}

/** Tarjeta de indicador: título arriba, número al centro y nota abajo; el ícono a la derecha. */
function Indicador({
  titulo,
  valor,
  nota,
  Icono,
  alerta = false,
}: {
  titulo: string
  valor: number
  nota: string
  Icono: LucideIcon
  alerta?: boolean
}) {
  return (
    <Card className="flex items-start justify-between gap-4 p-5">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-sm text-gris-500">{titulo}</p>
        <p className="font-display text-3xl font-bold leading-tight">{valor}</p>
        <p className={alerta ? 'text-xs font-semibold text-error' : 'text-xs text-gris-500'}>{nota}</p>
      </div>
      <span
        aria-hidden
        className={`flex size-11 shrink-0 items-center justify-center rounded-full ${alerta ? 'bg-error-bg text-error' : 'bg-azul-50 text-azul-600'}`}
      >
        <Icono className="size-5" />
      </span>
    </Card>
  )
}

function SkeletonPanel() {
  return (
    <section role="status" aria-busy="true" className="mx-auto flex w-full max-w-[1200px] flex-col gap-6">
      <span className="sr-only">Cargando el panel…</span>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Skeleton className="h-8 w-72" />
          <Skeleton className="mt-2 h-4 w-48" />
        </div>
        <div className="flex gap-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-11 w-40" />
          ))}
        </div>
      </header>
      <div className="grid grid-cols-2 gap-4">
        {[0, 1].map((i) => (
          <Card key={i} className="flex items-start justify-between gap-4 p-5">
            <div className="flex flex-col gap-2">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-8 w-10" />
              <Skeleton className="h-3 w-20" />
            </div>
            <Skeleton className="size-11 rounded-full" />
          </Card>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 landscape:grid-cols-2">
        <SkeletonLista filas={4} className="p-5" />
        <SkeletonLista filas={4} className="p-5" />
      </div>
    </section>
  )
}
