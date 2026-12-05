import { Link } from 'react-router'
import { CalendarDays, ClipboardList, Search, UserPlus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardTitle } from '@/components/ui/card'
import { Cargando, ErrorCarga } from '@/features/expediente/componentes/Estados'
import { BadgeTipo } from '@/features/citas/componentes'
import { usePacientes } from '@/features/citas/nombres'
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

  if (datos.status === 'loading') return <Cargando texto="Cargando el panel…" />
  if (datos.status === 'error') return <ErrorCarga error={datos.error} onReintentar={datos.recargar} />
  const [medico, citasHoy, revaloraciones] = datos.data
  const ahora = new Date().toISOString()
  const vencidas = revaloraciones.filter((c) => c.fecha_hora < ahora && diaEnZona(c.fecha_hora) < hoy)

  return (
    <section className="mx-auto flex w-full max-w-[1200px] flex-col gap-6">
      <header>
        <h1 className="font-display text-2xl font-bold">
          {saludo()}, {medico.nombre}
        </h1>
        <p className="text-sm text-gris-500 first-letter:uppercase">{diaLargo(hoy, true)}</p>
      </header>

      <div className="grid gap-4 landscape:grid-cols-3 portrait:grid-cols-2">
        <Card className="flex flex-col gap-1 p-5">
          <p className="text-sm text-gris-500">Citas de hoy</p>
          <p className="font-display text-3xl font-bold">{citasHoy.length}</p>
          <p className="text-xs text-gris-500">programadas</p>
        </Card>
        <Card className="flex flex-col gap-1 p-5">
          <p className="text-sm text-gris-500">Revaloraciones pendientes</p>
          <p className="font-display text-3xl font-bold">{revaloraciones.length}</p>
          <p className={vencidas.length ? 'text-xs font-semibold text-error' : 'text-xs text-gris-500'}>
            {vencidas.length ? `${vencidas.length} ${vencidas.length === 1 ? 'vencida' : 'vencidas'}` : 'ninguna vencida'}
          </p>
        </Card>
        <Card className="flex flex-col gap-2 p-5 portrait:col-span-2">
          <p className="text-sm text-gris-500">Accesos rápidos</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link to="/pacientes/nuevo">
                <UserPlus aria-hidden /> Nuevo paciente
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/pacientes">
                <Search aria-hidden /> Buscar paciente
              </Link>
            </Button>
          </div>
        </Card>
      </div>

      <div className="grid gap-6 landscape:grid-cols-2">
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
