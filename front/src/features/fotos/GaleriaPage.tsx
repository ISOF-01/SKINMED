import { useCallback, useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { Images, Plus } from 'lucide-react'
import { expedienteApi } from '@/features/expediente/api'
import { Breadcrumb } from '@/features/expediente/componentes/Breadcrumb'
import { Cargando, ErrorCarga } from '@/features/expediente/componentes/Estados'
import { PacienteHeader } from '@/features/expediente/componentes/PacienteHeader'
import { ExpedienteTabs } from '@/features/expediente/componentes/ExpedienteTabs'
import { fotosApi } from '@/features/fotos/api'
import { DIAS_REVALORACION, agruparPorProcedimiento, type GrupoProcedimiento } from '@/features/fotos/agrupar'
import type { Angulo, Fotografia } from '@/features/fotos/tipos'
import { ANGULO_LABEL, ANGULOS } from '@/features/fotos/tipos'
import { ProcedimientoCard, fotosEnOrden } from '@/features/fotos/componentes/ProcedimientoCard'
import { Miniatura } from '@/features/fotos/componentes/Miniatura'
import { VisorAmpliado } from '@/features/fotos/componentes/VisorAmpliado'
import { BadgeAutorizacion, motivoBloqueo } from '@/features/fotos/componentes/Autorizacion'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card, CardTitle } from '@/components/ui/card'
import { PillGroup } from '@/components/ui/segmented'
import { useAsync } from '@/lib/useAsync'
import { formatFecha } from '@/lib/utils'

type Filtro = 'todos' | Angulo
const FILTROS: { value: Filtro; label: string }[] = [
  { value: 'todos', label: 'Todos los ángulos' },
  ...ANGULOS.map((a) => ({ value: a.valor as Filtro, label: a.label })),
]

/** Etiqueta corta de cada sesión dentro de su procedimiento ("Antes", "Revaloración"…) */
function etapas(grupos: GrupoProcedimiento[]): Map<number, string> {
  const m = new Map<number, string>()
  for (const g of grupos) {
    if (g.antes) m.set(g.antes.id, 'Antes')
    g.revaloraciones.forEach((s, i) => m.set(s.id, g.consulta ? (i === 0 ? 'Reval.' : 'Seguim.') : 'Sesión'))
  }
  return m
}

/** Pestaña Fotos del expediente: fotos agrupadas por procedimiento (Evelyn Rendón). */
export function GaleriaPage() {
  const id = Number(useParams().id)
  const guardada = (useLocation().state as { guardada?: boolean } | null)?.guardada === true
  const [avisoVisible, setAvisoVisible] = useState(guardada)
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [abierta, setAbierta] = useState<number | null>(null)

  const estado = useAsync(
    () =>
      Promise.all([
        expedienteApi.paciente(id),
        fotosApi.sesiones(id),
        fotosApi.autorizacion(id),
        expedienteApi.consultas(id, 50),
      ]),
    [id],
  )
  const datos = estado.status === 'ok' ? estado.data : null

  const grupos = useMemo(
    () => (datos ? agruparPorProcedimiento(datos[1], datos[3].items) : []),
    [datos],
  )
  const etapaDe = useMemo(() => etapas(grupos), [grupos])

  // Fotos visibles en el mismo orden en que se muestran (anterior/siguiente en la vista ampliada).
  const visibles = useMemo<Fotografia[]>(
    () =>
      grupos
        .flatMap((g) => [...(g.antes ? [g.antes] : []), ...g.revaloraciones])
        .flatMap((s) => fotosEnOrden(s))
        .filter((f) => filtro === 'todos' || f.angulo === filtro),
    [grupos, filtro],
  )
  const abrir = useCallback((f: Fotografia) => setAbierta(visibles.findIndex((v) => v.id === f.id)), [visibles])
  const cerrar = useCallback(() => setAbierta(null), [])

  if (estado.status === 'loading') return <Cargando texto="Cargando fotos…" />
  if (estado.status === 'error') return <ErrorCarga error={estado.error} onReintentar={estado.recargar} />

  const [paciente, sesiones, autorizacion] = estado.data
  const totalFotos = sesiones.reduce((n, s) => n + s.fotografias.length, 0)
  const procedimientos = grupos.filter((g) => g.consulta)
  const faltan = procedimientos.filter((g) => g.revaloracion?.estado === 'vencida')
  const vacia = sesiones.length === 0 && procedimientos.length === 0

  return (
    <>
      <Breadcrumb items={[{ label: 'Pacientes', to: '/pacientes' }, { label: paciente.folio }]} />
      <PacienteHeader paciente={paciente} />
      <ExpedienteTabs pacienteId={id} />

      {avisoVisible && (
        <Callout
          tipo="exito"
          titulo="Sesión de fotos guardada"
          className="mt-6"
          accion={
            <Button variant="ghost" size="sm" onClick={() => setAvisoVisible(false)}>
              Cerrar
            </Button>
          }
        >
          Las 3 fotos quedaron registradas con folio, fecha y hora.
        </Callout>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold">Fotos por procedimiento</h2>
          <p className="text-sm text-gris-500">
            {vacia
              ? 'Sin sesiones registradas'
              : `${procedimientos.length} ${procedimientos.length === 1 ? 'procedimiento' : 'procedimientos'} · ${sesiones.length} ${sesiones.length === 1 ? 'sesión' : 'sesiones'} · ${totalFotos} fotos · solo uso clínico`}
          </p>
        </div>
        <Button asChild>
          <Link to={`/pacientes/${id}/fotos/captura`}>
            <Plus aria-hidden /> Tomar fotos
          </Link>
        </Button>
      </div>

      {vacia ? (
        <Card className="mt-6 flex flex-col items-center gap-3 py-12 text-center">
          <div className="flex size-14 items-center justify-center rounded-full bg-azul-50">
            <Images className="size-6 text-azul-600" aria-hidden />
          </div>
          <p className="font-display text-lg font-semibold">Aún no hay fotografías</p>
          <p className="max-w-sm text-sm text-gris-500">
            Toma las fotos de frente y de ambos perfiles antes del procedimiento y en la revaloración.
          </p>
          <Button asChild className="mt-2">
            <Link to={`/pacientes/${id}/fotos/captura`}>Tomar fotos</Link>
          </Button>
        </Card>
      ) : (
        <>
          {faltan.length > 0 && (
            <Callout
              tipo="aviso"
              className="mt-4"
              titulo={faltan.length === 1 ? 'Falta 1 revaloración' : `Faltan ${faltan.length} revaloraciones`}
            >
              {faltan
                .map((g) => `${g.titulo} (debía ser el ${g.revaloracion?.estado === 'vencida' ? formatFecha(g.revaloracion.fecha) : ''})`)
                .join(' · ')}
            </Callout>
          )}

          <div className="mt-4">
            <PillGroup value={filtro} onChange={setFiltro} options={FILTROS} ariaLabel="Filtrar por ángulo" />
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-6">
              {filtro === 'todos' ? (
                grupos.map((g) => (
                  <ProcedimientoCard key={g.clave} grupo={g} pacienteId={id} folio={paciente.folio} onAbrir={abrir} />
                ))
              ) : (
                <Card>
                  <CardTitle className="mb-4">{ANGULO_LABEL[filtro]} en el tiempo</CardTitle>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {visibles.map((f) => (
                      <Miniatura
                        key={f.id}
                        foto={f}
                        etiqueta={`${etapaDe.get(f.sesion_id) ?? ''} ${formatFecha(f.creado_en)}`.trim()}
                        onAbrir={() => abrir(f)}
                      />
                    ))}
                  </div>
                </Card>
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-6">
              <Card>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <CardTitle>Autorización de fotos</CardTitle>
                  <BadgeAutorizacion autorizacion={autorizacion} />
                </div>
                {autorizacion.estado === 'autorizada' ? (
                  <p className="text-sm text-gris-700">
                    Firmada el <span className="font-mono">{formatFecha(autorizacion.firmado_en)}</span>. Las fotos son
                    solo para uso clínico y no se usan con fines publicitarios.
                  </p>
                ) : (
                  <>
                    <p className="text-sm text-gris-700">{motivoBloqueo(autorizacion).texto}</p>
                    <Button variant="outline" asChild className="mt-4">
                      <Link to={`/captura/${id}/autorizacion-fotos`}>Firmar autorización en tablet</Link>
                    </Button>
                  </>
                )}
              </Card>

              <Card>
                <CardTitle className="mb-3">Cómo se agrupan</CardTitle>
                <p className="text-sm text-gris-700">
                  Cada procedimiento muestra las fotos de <strong>antes</strong> (la sesión ligada a su consulta) y la
                  de <strong>revaloración</strong> (la siguiente sesión, a los {DIAS_REVALORACION} días). Al tomar fotos antes de un
                  procedimiento, elige su consulta para que quede en el grupo correcto.
                </p>
              </Card>
            </div>
          </div>
        </>
      )}

      {abierta !== null && visibles[abierta] && (
        <VisorAmpliado fotos={visibles} indice={abierta} onCambiar={setAbierta} onCerrar={cerrar} />
      )}
    </>
  )
}
