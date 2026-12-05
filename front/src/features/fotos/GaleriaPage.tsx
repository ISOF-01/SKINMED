import { useCallback, useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { Columns2, Images, Plus, Search } from 'lucide-react'
import { expedienteApi } from '@/features/expediente/api'
import { Breadcrumb } from '@/features/expediente/componentes/Breadcrumb'
import { ErrorCarga, EsqueletoExpediente } from '@/features/expediente/componentes/Estados'
import { PacienteHeader } from '@/features/expediente/componentes/PacienteHeader'
import { ExpedienteTabs } from '@/features/expediente/componentes/ExpedienteTabs'
import { fotosApi } from '@/features/fotos/api'
import {
  DIAS_REVALORACION,
  agruparPorProcedimiento,
  anioDe,
  coincide,
  estadoDe,
  ordenar,
  tiposDe,
  type FiltroEstado,
  type GrupoProcedimiento,
} from '@/features/fotos/agrupar'
import type { Angulo, Fotografia } from '@/features/fotos/tipos'
import { ANGULO_LABEL, ANGULOS } from '@/features/fotos/tipos'
import { ProcedimientoCard, enlaceComparar, fotosEnOrden } from '@/features/fotos/componentes/ProcedimientoCard'
import { Miniatura } from '@/features/fotos/componentes/Miniatura'
import { VisorAmpliado } from '@/features/fotos/componentes/VisorAmpliado'
import { BadgeAutorizacion, motivoBloqueo } from '@/features/fotos/componentes/Autorizacion'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { PillGroup } from '@/components/ui/segmented'
import { useAsync } from '@/lib/useAsync'
import { formatFecha } from '@/lib/utils'
import { Select } from '@/components/ui/select'

type FiltroAngulo = 'todos' | Angulo


/** El buscador aparece solo con muchos procedimientos; con pocos, bastan los filtros. */
const MINIMO_PARA_BUSCAR = 8

/** Etiqueta corta de cada sesión dentro de su procedimiento ("Antes", "Reval."…) */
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
  const [angulo, setAngulo] = useState<FiltroAngulo>('todos')
  const [estadoFiltro, setEstadoFiltro] = useState<FiltroEstado>('todos')
  const [tipo, setTipo] = useState<string>('todos')
  const [anio, setAnio] = useState<'todos' | number>('todos')
  const [busqueda, setBusqueda] = useState('')
  // null = el médico no ha abierto ni cerrado nada: se muestran el más reciente y los que tienen revaloración vencida.
  const [abiertos, setAbiertos] = useState<Set<string> | null>(null)
  const [abierta, setAbierta] = useState<number | null>(null)

  const estado = useAsync(
    () =>
      Promise.all([expedienteApi.paciente(id), fotosApi.sesiones(id), fotosApi.autorizacion(id), fotosApi.consultas(id)]),
    [id],
  )
  const datos = estado.status === 'ok' ? estado.data : null

  const todos = useMemo(() => (datos ? ordenar(agruparPorProcedimiento(datos[1], datos[3])) : []), [datos])
  // "Comparar antes y después" general: el procedimiento más reciente que ya tiene antes y revaloración.
  const paraComparar = useMemo(() => {
    const listos = todos.filter((g) => g.consulta && g.antes && g.revaloraciones.length > 0)
    listos.sort((a, b) => b.consulta!.fecha.localeCompare(a.consulta!.fecha))
    const g = listos[0]
    return g ? enlaceComparar(id, g.antes!.id, g.revaloraciones[g.revaloraciones.length - 1].id) : null
  }, [todos, id])
  const grupos = useMemo(
    () =>
      todos.filter(
        (g) =>
          (estadoFiltro === 'todos' || estadoDe(g) === estadoFiltro) &&
          (tipo === 'todos' || tiposDe(g).includes(tipo)) &&
          (anio === 'todos' || anioDe(g) === anio) &&
          coincide(g, busqueda),
      ),
    [todos, estadoFiltro, tipo, anio, busqueda],
  )
  const etapaDe = useMemo(() => etapas(todos), [todos])

  const abiertosPorDefecto = useMemo(() => {
    const masReciente = todos
      .filter((g) => g.consulta)
      .reduce<GrupoProcedimiento | null>(
        (m, g) => (!m || g.consulta!.fecha > m.consulta!.fecha ? g : m),
        null,
      )
    return new Set(todos.filter((g) => g === masReciente || g.revaloracion?.estado === 'vencida').map((g) => g.clave))
  }, [todos])
  const abiertosActuales = abiertos ?? abiertosPorDefecto
  const alternar = (clave: string) => {
    const nuevo = new Set(abiertosActuales)
    if (nuevo.has(clave)) nuevo.delete(clave)
    else nuevo.add(clave)
    setAbiertos(nuevo)
  }

  // Fotos visibles en el orden en que se muestran (anterior/siguiente en la vista ampliada).
  const visibles = useMemo<Fotografia[]>(
    () =>
      grupos
        .filter((g) => angulo !== 'todos' || abiertosActuales.has(g.clave))
        .flatMap((g) => [...(g.antes ? [g.antes] : []), ...g.revaloraciones])
        .flatMap((s) => fotosEnOrden(s))
        .filter((f) => angulo === 'todos' || f.angulo === angulo),
    [grupos, angulo, abiertosActuales],
  )
  const abrir = useCallback((f: Fotografia) => setAbierta(visibles.findIndex((v) => v.id === f.id)), [visibles])
  const cerrar = useCallback(() => setAbierta(null), [])

  if (estado.status === 'loading')
    return (
      <EsqueletoExpediente pacienteId={id} texto="Cargando fotos…">
        <SkeletonGaleria />
      </EsqueletoExpediente>
    )
  if (estado.status === 'error') return <ErrorCarga error={estado.error} onReintentar={estado.recargar} />

  const [paciente, sesiones, autorizacion] = estado.data
  const totalFotos = sesiones.reduce((n, s) => n + s.fotografias.length, 0)
  const procedimientos = todos.filter((g) => g.consulta)
  const faltan = procedimientos.filter((g) => g.revaloracion?.estado === 'vencida')
  const vacia = sesiones.length === 0 && procedimientos.length === 0

  const cuenta = (e: FiltroEstado) => (e === 'todos' ? todos.length : todos.filter((g) => estadoDe(g) === e).length)
  const ESTADOS: { value: FiltroEstado; label: string }[] = [
    { value: 'todos', label: `Todos (${cuenta('todos')})` },
    { value: 'falta', label: `Falta revaloración (${cuenta('falta')})` },
    { value: 'proxima', label: `Revaloración próxima (${cuenta('proxima')})` },
    { value: 'completo', label: `Completos (${cuenta('completo')})` },
  ]
  const tipos = [...new Set(procedimientos.flatMap(tiposDe))]
  const anios = [...new Set(procedimientos.map(anioDe))]
    .filter((a): a is number => a !== null)
    .sort((a, b) => b - a)
  const hayFiltros = estadoFiltro !== 'todos' || tipo !== 'todos' || anio !== 'todos' || busqueda.trim() !== ''
  const quitarFiltros = () => {
    setEstadoFiltro('todos')
    setTipo('todos')
    setAnio('todos')
    setBusqueda('')
  }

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
        <div className="flex flex-wrap gap-2">
          {paraComparar && (
            <Button asChild variant="outline">
              <Link to={paraComparar}>
                <Columns2 aria-hidden /> Comparar antes y después
              </Link>
            </Button>
          )}
          <Button asChild>
            <Link to={`/pacientes/${id}/fotos/captura`}>
              <Plus aria-hidden /> Tomar fotos
            </Link>
          </Button>
        </div>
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
              accion={
                estadoFiltro !== 'falta' ? (
                  <Button variant="ghost" size="sm" onClick={() => setEstadoFiltro('falta')}>
                    Ver
                  </Button>
                ) : undefined
              }
            >
              {faltan
                .map(
                  (g) =>
                    `${g.titulo} del ${formatFecha(g.consulta!.fecha)} (debía ser el ${
                      g.revaloracion?.estado === 'vencida' ? formatFecha(g.revaloracion.fecha) : ''
                    })`,
                )
                .join(' · ')}
            </Callout>
          )}

          <div className="mt-4 flex flex-col gap-3">
            <PillGroup value={estadoFiltro} onChange={setEstadoFiltro} options={ESTADOS} ariaLabel="Filtrar por revaloración" />
            <div className="flex flex-wrap items-center gap-3">
              {procedimientos.length > MINIMO_PARA_BUSCAR && (
                <label className="relative min-w-56 flex-1">
                  <span className="sr-only">Buscar procedimiento, zona o producto</span>
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gris-500"
                    aria-hidden
                  />
                  <input
                    type="search"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder="Buscar procedimiento, zona o producto"
                    className="h-11 w-full rounded-md border border-gris-300 bg-blanco pl-9 pr-3 text-base"
                  />
                </label>
              )}
              {tipos.length > 1 && (
                <Select
                  aria-label="Tipo de procedimiento"
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value)}
                  className="text-base"
                >
                  <option value="todos">Todos los productos</option>
                  {tipos.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              )}
              {anios.length > 1 && (
                <Select
                  aria-label="Año"
                  value={anio}
                  onChange={(e) => setAnio(e.target.value === 'todos' ? 'todos' : Number(e.target.value))}
                  className="text-base"
                >
                  <option value="todos">Todos los años</option>
                  {anios.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </Select>
              )}
              <Select
                aria-label="Ángulo"
                value={angulo}
                onChange={(e) => setAngulo(e.target.value as FiltroAngulo)}
                className="text-base"
              >
                <option value="todos">Todos los ángulos</option>
                {ANGULOS.map((a) => (
                  <option key={a.valor} value={a.valor}>
                    Solo {a.label.toLowerCase()}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-4">
              {hayFiltros && grupos.length > 0 && (
                <p className="text-sm text-gris-500">
                  {grupos.length} de {todos.length} ·{' '}
                  <button type="button" onClick={quitarFiltros} className="font-semibold text-azul-600 hover:underline">
                    Quitar filtros
                  </button>
                </p>
              )}
              {grupos.length === 0 ? (
                <Card className="flex flex-col items-center gap-3 py-10 text-center">
                  <p className="font-display text-lg font-semibold">Ningún procedimiento coincide</p>
                  <p className="text-sm text-gris-500">Prueba con otro filtro o con otras palabras.</p>
                  <Button variant="outline" onClick={quitarFiltros}>
                    Quitar filtros
                  </Button>
                </Card>
              ) : angulo === 'todos' ? (
                grupos.map((g) => (
                  <ProcedimientoCard
                    key={g.clave}
                    grupo={g}
                    pacienteId={id}
                    folio={paciente.folio}
                    abierto={abiertosActuales.has(g.clave)}
                    onAlternar={() => alternar(g.clave)}
                    onAbrir={abrir}
                  />
                ))
              ) : (
                <Card>
                  <CardTitle className="mb-4">{ANGULO_LABEL[angulo]} en el tiempo</CardTitle>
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
                  de <strong>revaloración</strong> (la siguiente sesión, a los {DIAS_REVALORACION} días). Toca un
                  procedimiento para abrirlo o cerrarlo. Los que tienen la revaloración vencida aparecen primero.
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

/** Sesiones de fotos: tres miniaturas por sesión. */
function SkeletonGaleria() {
  return (
    <div className="flex flex-col gap-6">
      {[0, 1].map((i) => (
        <Card key={i}>
          <Skeleton className="mb-4 h-6 w-48" />
          <div className="grid grid-cols-3 gap-4">
            {[0, 1, 2].map((j) => (
              <Skeleton key={j} className="aspect-[3/4] w-full" />
            ))}
          </div>
        </Card>
      ))}
    </div>
  )
}
