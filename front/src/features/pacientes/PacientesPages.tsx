import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronRight, Loader2, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorCarga } from '@/features/expediente/componentes/Estados'
import { sesionCaptura } from '@/features/captura/sesionCaptura'
import { useAsync } from '@/lib/useAsync'
import { pacientesApi } from './api'
import type { Paciente } from './tipos'

export type EstadoPaciente =
  | 'Revaloración pendiente'
  | 'Activo'
  | 'Alta'

interface PacienteItem {
  id: number
  folio: string
  nombre: string
  iniciales: string
  edad: number | null
  ultimaVisita: string | null
  proximaCita: string | null
  estado: EstadoPaciente
}

interface ListaPacientesPageProps {
  onNuevoPaciente?: () => void
  onAbrirExpediente?: (id: number) => void
}

/** El backend pagina con limit/offset (issue #32). */
const POR_PAGINA = 50
const ESPERA_BUSQUEDA_MS = 300

const ESTADOS_BADGE: Record<EstadoPaciente, string> = {
  'Revaloración pendiente': 'bg-aviso-bg text-aviso',
  Activo: 'bg-exito-bg text-exito',
  Alta: 'bg-gris-100 text-gris-700',
}

type FiltroEstado = 'activos' | 'revaloracion' | 'baja'

/** activos y baja van al backend (activo=true/false); revaloración filtra los activos ya cargados. */
const ESTADOS_FILTRO: Array<{ label: string; valor: FiltroEstado }> = [
  { label: 'Activos', valor: 'activos' },
  { label: 'Revaloración', valor: 'revaloracion' },
  { label: 'Dados de baja', valor: 'baja' },
]

function calcularEdad(fechaNacimiento: string | null): number | null {
  if (!fechaNacimiento) return null
  const nacimiento = new Date(`${fechaNacimiento}T00:00:00`)
  if (Number.isNaN(nacimiento.getTime())) return null
  const hoy = new Date()
  let edad = hoy.getFullYear() - nacimiento.getFullYear()
  if (
    hoy.getMonth() < nacimiento.getMonth() ||
    (hoy.getMonth() === nacimiento.getMonth() && hoy.getDate() < nacimiento.getDate())
  ) {
    edad -= 1
  }
  return edad
}

function fechaCorta(valor: string | null): string | null {
  if (!valor) return null
  const soloFecha = /^\d{4}-\d{2}-\d{2}$/.test(valor)
  const fecha = soloFecha
    ? new Date(`${valor}T00:00:00`)
    : new Date(valor)
  return Number.isNaN(fecha.getTime())
    ? null
    : fecha.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

function convertirPaciente(paciente: Paciente): PacienteItem {
  const nombre = `${paciente.nombre} ${paciente.apellidos}`.trim()
  const proximaCita = fechaCorta(paciente.proxima_revaloracion ?? null)
  const estado: EstadoPaciente = !paciente.activo
    ? 'Alta'
    : proximaCita
      ? 'Revaloración pendiente'
      : 'Activo'
  return {
    id: paciente.id,
    folio: paciente.folio,
    nombre,
    iniciales: nombre
      .split(/\s+/)
      .slice(0, 2)
      .map((parte) => parte[0] ?? '')
      .join('')
      .toUpperCase(),
    edad: calcularEdad(paciente.fecha_nacimiento),
    ultimaVisita: fechaCorta(paciente.ultima_visita ?? null),
    proximaCita,
    estado,
  }
}

export function ListaPacientesPage({
  onNuevoPaciente,
  onAbrirExpediente,
}: ListaPacientesPageProps) {
  const navigate = useNavigate()
  const [busqueda, setBusqueda] = useState('')
  const [termino, setTermino] = useState('')
  const [estadoFiltro, setEstadoFiltro] = useState<FiltroEstado>('activos')
  const [pagina, setPagina] = useState(1)

  // Espera 300 ms después de la última tecla antes de buscar en el backend (nombre, apellidos o folio).
  useEffect(() => {
    const t = setTimeout(() => {
      setTermino(busqueda.trim())
      setPagina(1)
    }, ESPERA_BUSQUEDA_MS)
    return () => clearTimeout(t)
  }, [busqueda])

  const datos = useAsync(
    () =>
      pacientesApi.listar({
        q: termino || undefined,
        activo: estadoFiltro !== 'baja',
        limit: POR_PAGINA,
        offset: (pagina - 1) * POR_PAGINA,
      }),
    [termino, estadoFiltro, pagina],
  )

  const pacientes = useMemo(
    // Mientras se busca, se sigue mostrando el resultado anterior (no se vacía la tabla con cada tecla).
    () => (datos.status === 'ok' ? datos.data : datos.status === 'loading' ? (datos.anterior ?? []) : []).map(convertirPaciente),
    [datos],
  )

  const pacientesPagina = useMemo(
    () => (estadoFiltro === 'revaloracion' ? pacientes.filter((p) => p.estado === 'Revaloración pendiente') : pacientes),
    [pacientes, estadoFiltro],
  )
  // Sin total en la respuesta: si llegó una página llena, puede haber más.
  const hayMas = pacientes.length === POR_PAGINA
  const inicio = pacientes.length ? (pagina - 1) * POR_PAGINA + 1 : 0
  const fin = (pagina - 1) * POR_PAGINA + pacientes.length

  const handleNuevo = () => {
    if (onNuevoPaciente) {
      onNuevoPaciente()
      return
    }
    // El paciente nuevo llena sus datos en la tablet (modo captura). Se descarta una captura anterior sin terminar.
    sesionCaptura.borrar('nuevo')
    navigate('/captura/nuevo')
  }

  const handleAbrir = (id: number) => {
    if (onAbrirExpediente) {
      onAbrirExpediente(id)
      return
    }
    navigate(`/pacientes/${id}`)
  }

  const irAExpediente = (paciente: PacienteItem) =>
    onAbrirExpediente ? (
      <button
        type="button"
        onClick={() => handleAbrir(paciente.id)}
        className="font-semibold text-gris-900 hover:text-azul-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-azul-600"
      >
        {paciente.nombre}
      </button>
    ) : (
      <Link
        to={`/pacientes/${paciente.id}`}
        className="font-semibold text-gris-900 hover:text-azul-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-azul-600"
      >
        {paciente.nombre}
      </Link>
    )

  const cargando = datos.status === 'loading'
  /** Primera carga: todavía no hay nada que mostrar, va el skeleton de la tabla. */
  const primeraCarga = cargando && datos.anterior === undefined

  return (
    <section className="mx-auto w-full max-w-[1200px] space-y-5 font-sans text-gris-900">
      <header className="flex items-start justify-between gap-3 sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-[28px]">
            Pacientes
          </h1>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-gris-500 sm:text-sm">
            {estadoFiltro === 'baja' ? 'Dados de baja' : 'Expedientes activos'}
            {termino && ` · búsqueda «${termino}»`}
            {cargando && !primeraCarga && (
              <span role="status" className="inline-flex items-center gap-1">
                <Loader2 className="size-3.5 animate-spin" aria-hidden /> Buscando…
              </span>
            )}
          </p>
        </div>
        <Button onClick={handleNuevo} className="shrink-0">
          <Plus aria-hidden />
          <span className="sm:hidden">Nuevo</span>
          <span className="hidden sm:inline">Nuevo paciente</span>
        </Button>
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="sm:col-span-8">
          <Label htmlFor="buscar-paciente">Buscar paciente</Label>
          <Input
            id="buscar-paciente"
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Nombre, apellidos o folio (PAC-000001)…"
          />
        </div>
        <div className="hidden sm:block sm:col-span-4">
          <Label htmlFor="filtro-estado">Estado</Label>
          <Select
            id="filtro-estado"
            value={estadoFiltro}
            onChange={(e) => {
              setEstadoFiltro(e.target.value as FiltroEstado)
              setPagina(1)
            }}
          >
            {ESTADOS_FILTRO.map(({ label, valor }) => (
              <option key={valor} value={valor}>{label}</option>
            ))}
          </Select>
        </div>
      </div>

      <div
        role="group"
        aria-label="Filtrar por estado"
        className="flex items-center gap-2 overflow-x-auto pb-1 sm:hidden"
      >
        {ESTADOS_FILTRO.map(({ label, valor }) => (
          <Button
            key={valor}
            type="button"
            size="sm"
            variant={estadoFiltro === valor ? 'default' : 'outline'}
            onClick={() => {
              setEstadoFiltro(valor)
              setPagina(1)
            }}
            className="h-9 shrink-0 rounded-full"
          >
            {label}
          </Button>
        ))}
      </div>

      {datos.status === 'error' && <ErrorCarga error={datos.error} onReintentar={datos.recargar} />}
      {primeraCarga && <SkeletonPacientes />}

      {datos.status !== 'error' && !primeraCarga && (
      <div aria-busy={cargando} className={cargando ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
      <div className="space-y-2.5 md:hidden">
        {pacientesPagina.length === 0 ? (
          <Card className="p-6 text-center text-sm text-gris-500">
            No se encontraron pacientes.
          </Card>
        ) : (
          pacientesPagina.map((paciente) => (
            <Card key={paciente.id} className="flex items-center justify-between gap-3 p-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rosa-100 text-xs font-bold text-rosa-700">
                  {paciente.iniciales}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm">{irAExpediente(paciente)}</p>
                  <p className="mt-0.5 font-mono text-xs text-gris-500">
                    {paciente.folio} · {paciente.edad === null ? 'Edad no registrada' : `${paciente.edad} años`}
                  </p>
                  <span className={`mt-1.5 inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium ${ESTADOS_BADGE[paciente.estado]}`}>
                    {paciente.estado}
                  </span>
                </div>
              </div>
              {!onAbrirExpediente && (
                <Link
                  aria-label={`Abrir expediente de ${paciente.nombre}`}
                  to={`/pacientes/${paciente.id}`}
                  className="flex size-11 shrink-0 items-center justify-center rounded-md text-azul-600 hover:bg-azul-50"
                >
                  <ChevronRight className="size-5" aria-hidden />
                </Link>
              )}
            </Card>
          ))
        )}
      </div>

      <Card className="hidden overflow-hidden p-0 md:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-gris-100 bg-gris-50 text-[11px] font-semibold uppercase tracking-wider text-gris-500">
                <th className="px-4 py-3">Folio</th>
                <th className="px-4 py-3">Paciente</th>
                <th className="hidden px-4 py-3 lg:table-cell">Edad</th>
                <th className="hidden px-4 py-3 lg:table-cell">Última visita</th>
                <th className="px-4 py-3">Próxima cita</th>
                <th className="px-4 py-3">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gris-100 text-sm">
              {pacientesPagina.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gris-500">
                    No se encontraron pacientes.
                  </td>
                </tr>
              ) : (
                pacientesPagina.map((paciente) => (
                  <tr key={paciente.id} className="hover:bg-gris-50">
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-gris-700">
                      {paciente.folio}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">{irAExpediente(paciente)}</td>
                    <td className="hidden px-4 py-3.5 text-gris-700 lg:table-cell">
                      {paciente.edad ?? '—'}
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3.5 font-mono text-xs text-gris-700 lg:table-cell">
                      {paciente.ultimaVisita ?? '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-gris-700">
                      {paciente.proximaCita ?? '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${ESTADOS_BADGE[paciente.estado]}`}>
                        {paciente.estado}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      </div>
      )}

      <footer className="flex items-center justify-between gap-3 text-xs text-gris-500">
        <p>{pacientes.length ? `Mostrando ${inicio}–${fin}` : 'Sin resultados'}</p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={pagina <= 1 || cargando}
            onClick={() => setPagina((actual) => Math.max(1, actual - 1))}
          >
            Anterior
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!hayMas || cargando}
            onClick={() => setPagina((actual) => actual + 1)}
          >
            Siguiente
          </Button>
        </div>
      </footer>
    </section>
  )
}

/** Primera carga: la misma tabla (y tarjetas en celular) con renglones grises. */
function SkeletonPacientes() {
  const filas = [0, 1, 2, 3, 4, 5]
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Cargando pacientes…</span>
      <div className="space-y-2.5 md:hidden">
        {filas.map((i) => (
          <Card key={i} className="flex items-center gap-3 p-3.5">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <div className="flex-1">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="mt-2 h-3 w-1/3" />
            </div>
          </Card>
        ))}
      </div>
      <Card className="hidden overflow-hidden p-0 md:block">
        <div className="flex gap-4 border-b border-gris-100 bg-gris-50 px-4 py-3">
          {[16, 40, 14, 18, 12].map((w, i) => (
            <Skeleton key={i} className="h-3" style={{ width: `${w}%` }} />
          ))}
        </div>
        {filas.map((i) => (
          <div key={i} className="flex items-center gap-4 border-b border-gris-100 px-4 py-4 last:border-0">
            <Skeleton className="h-3.5 w-[12%]" />
            <Skeleton className="h-4 w-[30%]" />
            <Skeleton className="h-3.5 w-[8%]" />
            <Skeleton className="h-3.5 w-[14%]" />
            <Skeleton className="ml-auto h-6 w-20 rounded-full" />
          </div>
        ))}
      </Card>
    </div>
  )
}

export default ListaPacientesPage
