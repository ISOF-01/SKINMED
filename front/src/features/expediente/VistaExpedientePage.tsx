import { Link, useParams } from 'react-router'
import { expedienteApi } from '@/features/expediente/api'
import { useAsync } from '@/lib/useAsync'
import { Breadcrumb } from '@/features/expediente/componentes/Breadcrumb'
import { ErrorCarga, EsqueletoExpediente } from '@/features/expediente/componentes/Estados'
import { PacienteHeader } from '@/features/expediente/componentes/PacienteHeader'
import { ExpedienteTabs } from '@/features/expediente/componentes/ExpedienteTabs'
import { NotaCard } from '@/features/expediente/componentes/NotaCard'
import { UltimasFotos } from '@/features/fotos/componentes/UltimasFotos'
import { Badge } from '@/components/ui/badge'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { diasHasta, fechaLocal, formatFecha, formatHora } from '@/lib/utils'
import { tituloDe } from '@/features/consentimientos/tipos'
import type { Nota, Paciente } from '@/features/expediente/tipos'

const UNIDAD: Record<string, string> = { U: 'U', ml: 'ml', sesion: 'sesión' }
const MESES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']

/** "hoy", "mañana", "en 12 días", "hace 3 días" */
function textoDias(n: number): string {
  if (n === 0) return 'hoy'
  if (n === 1) return 'mañana'
  return n > 0 ? `en ${n} días` : `hace ${-n} días`
}

export function VistaExpedientePage() {
  const id = Number(useParams().id)
  const estado = useAsync(
    () =>
      Promise.all([
        expedienteApi.paciente(id),
        expedienteApi.consultas(id),
        expedienteApi.consentimientos(id),
        expedienteApi.proximaRevaloracion(id),
      ]),
    [id],
  )

  if (estado.status === 'loading') return <EsqueletoExpediente pacienteId={id} />
  if (estado.status === 'error') return <ErrorCarga error={estado.error} onReintentar={estado.recargar} />

  const [paciente, consultas, consentimientos, revaloracion] = estado.data
  const ultima: Nota | undefined = consultas[0]
  const procedimientos = consultas
    .slice(0, 5)
    .flatMap((c) => c.procedimientos.map((p) => ({ ...p, fecha: c.fecha })))
  // Día local (AAAA-MM-DD) de la revaloración programada en la agenda.
  const proxima = revaloracion ? fechaLocal(new Date(revaloracion.fecha_hora)) : null
  const diaSemana = revaloracion
    ? new Date(revaloracion.fecha_hora).toLocaleDateString('es-MX', { weekday: 'long' })
    : ''

  return (
    <>
      <Breadcrumb items={[{ label: 'Pacientes', to: '/pacientes' }, { label: paciente.folio }]} />
      <PacienteHeader paciente={paciente} />
      <ExpedienteTabs pacienteId={id} />

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Última consulta</CardTitle>
              {consultas.length > 0 && (
                <Link
                  to={`/pacientes/${id}/consultas`}
                  className="text-sm font-semibold text-azul-600 hover:underline"
                >
                  Ver todas ({consultas.length})
                </Link>
              )}
            </CardHeader>
            {ultima ? (
              <NotaCard consulta={ultima} />
            ) : (
              <p className="text-sm text-gris-500">Sin consultas registradas.</p>
            )}
            <p className="mt-3 text-xs text-gris-500">
              Las notas no se editan. Para corregir, registra una nota nueva.
            </p>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Procedimientos recientes</CardTitle>
            </CardHeader>
            {procedimientos.length === 0 ? (
              <p className="text-sm text-gris-500">Sin procedimientos registrados.</p>
            ) : (
              <div className="overflow-x-auto rounded-md border border-gris-100">
                <table className="w-full min-w-[420px] text-left text-sm">
                  <thead className="bg-gris-50 text-xs font-semibold uppercase tracking-wide text-gris-700">
                    <tr>
                      <th className="px-4 py-3">Fecha</th>
                      <th className="px-4 py-3">Procedimiento</th>
                      <th className="px-4 py-3">Zona</th>
                      <th className="px-4 py-3 text-right">Cantidad</th>
                    </tr>
                  </thead>
                  <tbody>
                    {procedimientos.map((p) => (
                      <tr key={p.id} className="border-t border-gris-100">
                        <td className="px-4 py-3 font-mono">{formatFecha(p.fecha)}</td>
                        <td className="px-4 py-3">{p.producto}</td>
                        <td className="px-4 py-3">{p.zona}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono">
                          {p.cantidad} {UNIDAD[p.unidad] ?? p.unidad}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardTitle className="mb-4">Próxima cita</CardTitle>
            {proxima ? (
              <div className="flex items-center gap-4">
                <div className="w-14 overflow-hidden rounded-md border border-gris-100 text-center">
                  <p className="bg-rosa-700 py-0.5 text-xs font-semibold text-blanco">
                    {MESES[Number(proxima.slice(5, 7)) - 1]}
                  </p>
                  <p className="py-1 font-display text-2xl font-bold">{proxima.slice(8, 10)}</p>
                </div>
                <div>
                  <p className="font-display font-semibold">Revaloración</p>
                  <p className="text-sm text-gris-700">
                    <span className="capitalize">{diaSemana}</span> {formatFecha(proxima)} ·{' '}
                    <span className="font-mono font-semibold text-rosa-700">
                      {formatHora(revaloracion!.fecha_hora)}
                    </span>{' '}
                    · {textoDias(diasHasta(proxima))}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-gris-500">Sin cita programada.</p>
            )}
          </Card>

          <UltimasFotos pacienteId={id} />

          <Card>
            <CardTitle className="mb-2">Consentimientos</CardTitle>
            {consentimientos.length === 0 && (
              <p className="text-sm text-gris-500">Sin consentimientos firmados.</p>
            )}
            <ul>
              {consentimientos.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between border-b border-gris-100 py-3 text-sm last:border-0"
                >
                  {tituloDe(c)}
                  {c.respuesta === 'rechaza' ? (
                    <Badge variant="aviso">No autorizó</Badge>
                  ) : (
                    <Badge variant="exito">Firmado</Badge>
                  )}
                </li>
              ))}
            </ul>
          </Card>

          <DatosDelPaciente paciente={paciente} />
        </div>
      </div>
    </>
  )
}

const SIN_DATO = '—'

/** Datos generales del formato en papel. Se editan en "Editar datos". */
function DatosDelPaciente({ paciente: p }: { paciente: Paciente }) {
  const nacimiento = [p.lugar_nacimiento, p.entidad].filter(Boolean).join(', ')
  const filas: [string, string | null | undefined, boolean?][] = [
    ['Domicilio', p.domicilio],
    ['Correo', p.correo],
    ['Contacto de emergencia', p.contacto_emergencia],
    ['Ocupación', p.ocupacion],
    ['Estado civil', p.estado_civil],
    ['Escolaridad', p.escolaridad],
    ['Lugar de nacimiento', nacimiento],
    ['Grupo sanguíneo', p.grupo_sanguineo, true],
  ]
  return (
    <Card>
      <div className="mb-2 flex items-center justify-between gap-3">
        <CardTitle>Datos del paciente</CardTitle>
        <Link to={`/pacientes/${p.id}/editar`} className="text-sm font-semibold text-azul-600 hover:underline">
          Editar
        </Link>
      </div>
      <dl>
        {filas.map(([etiqueta, valor, mono]) => (
          <div key={etiqueta} className="flex items-baseline justify-between gap-4 border-b border-gris-100 py-2.5 text-sm last:border-0">
            <dt className="shrink-0 text-gris-500">{etiqueta}</dt>
            <dd className={`min-w-0 text-right break-words ${mono ? 'font-mono' : ''}`}>{valor || SIN_DATO}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}
