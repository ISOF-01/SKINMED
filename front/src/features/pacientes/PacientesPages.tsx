import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Cargando, ErrorCarga } from '@/features/expediente/componentes/Estados'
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
  diasDesdeUltimaVisita: number | null
  proximaCita: string | null
  estado: EstadoPaciente
}

interface ListaPacientesPageProps {
  onNuevoPaciente?: () => void
  onAbrirExpediente?: (id: number) => void
}

const POR_PAGINA = 10

const ESTADOS_BADGE: Record<EstadoPaciente, string> = {
  'Revaloración pendiente': 'bg-aviso-bg text-aviso',
  Activo: 'bg-exito-bg text-exito',
  Alta: 'bg-gris-100 text-gris-700',
}

const ESTADOS_FILTRO: Array<{ label: string; valor: string }> = [
  { label: 'Todos', valor: 'Todos' },
  { label: 'Revaloración', valor: 'Revaloración pendiente' },
  { label: 'Activo', valor: 'Activo' },
  { label: 'Alta', valor: 'Alta' },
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
    : fecha.toLocaleDateString('es-MX')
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
    ultimaVisita: null,
    diasDesdeUltimaVisita: null,
    proximaCita,
    estado,
  }
}

export function ListaPacientesPage({
  onNuevoPaciente,
  onAbrirExpediente,
}: ListaPacientesPageProps) {
  const navigate = useNavigate()
  const datos = useAsync(() => pacientesApi.listar(), [])
  const [busqueda, setBusqueda] = useState('')
  const [estadoFiltro, setEstadoFiltro] = useState('Todos')
  const [ultimaVisitaFiltro, setUltimaVisitaFiltro] = useState('todos')
  const [pagina, setPagina] = useState(1)

  const pacientes = useMemo(
    () => (datos.status === 'ok' ? datos.data.map(convertirPaciente) : []),
    [datos],
  )

  const pacientesFiltrados = useMemo(() => {
    const termino = busqueda.trim().toLowerCase()
    return pacientes.filter((paciente) => {
      const coincideTexto =
        !termino ||
        paciente.nombre.toLowerCase().includes(termino) ||
        paciente.folio.toLowerCase().includes(termino)
      const coincideEstado =
        estadoFiltro === 'Todos' || paciente.estado === estadoFiltro
      const dias = paciente.diasDesdeUltimaVisita
      const coincideFecha =
        ultimaVisitaFiltro === 'todos' ||
        (dias !== null &&
          ((ultimaVisitaFiltro === '30' && dias <= 30) ||
            (ultimaVisitaFiltro === '90' && dias <= 90)))
      return coincideTexto && coincideEstado && coincideFecha
    })
  }, [busqueda, estadoFiltro, ultimaVisitaFiltro, pacientes])

  const totalPaginas = Math.max(1, Math.ceil(pacientesFiltrados.length / POR_PAGINA))
  const paginaActual = Math.min(pagina, totalPaginas)
  const pacientesPagina = pacientesFiltrados.slice(
    (paginaActual - 1) * POR_PAGINA,
    paginaActual * POR_PAGINA,
  )
  const inicio = pacientesFiltrados.length ? (paginaActual - 1) * POR_PAGINA + 1 : 0
  const fin = Math.min(paginaActual * POR_PAGINA, pacientesFiltrados.length)

  const handleNuevo = () => {
    if (onNuevoPaciente) {
      onNuevoPaciente()
      return
    }
    navigate('/pacientes/nuevo')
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

  if (datos.status === 'loading') return <Cargando texto="Cargando pacientes…" />
  if (datos.status === 'error') {
    return <ErrorCarga error={datos.error} onReintentar={datos.recargar} />
  }

  return (
    <section className="mx-auto w-full max-w-[1200px] space-y-5 font-sans text-gris-900">
      <header className="flex items-start justify-between gap-3 sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-[28px]">
            Pacientes
          </h1>
          <p className="mt-0.5 text-xs text-gris-500 sm:text-sm">
            {pacientes.length} {pacientes.length === 1 ? 'expediente' : 'expedientes'}
          </p>
        </div>
        <Button onClick={handleNuevo} className="shrink-0">
          + <span className="sm:hidden">Nuevo</span>
          <span className="hidden sm:inline">Nuevo paciente</span>
        </Button>
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="sm:col-span-6">
          <Label htmlFor="buscar-paciente">Buscar paciente</Label>
          <Input
            id="buscar-paciente"
            type="search"
            value={busqueda}
            onChange={(e) => {
              setBusqueda(e.target.value)
              setPagina(1)
            }}
            placeholder="Nombre o folio…"
          />
        </div>
        <div className="hidden sm:block sm:col-span-3">
          <Label htmlFor="filtro-estado">Estado</Label>
          <select
            id="filtro-estado"
            value={estadoFiltro}
            onChange={(e) => {
              setEstadoFiltro(e.target.value)
              setPagina(1)
            }}
            className="h-11 w-full rounded-md border border-gris-300 bg-blanco px-3 text-sm text-gris-900 focus:border-azul-600 focus:outline-none focus:ring-2 focus:ring-azul-100"
          >
            {ESTADOS_FILTRO.map(({ label, valor }) => (
              <option key={valor} value={valor}>{label}</option>
            ))}
          </select>
        </div>
        <div className="hidden sm:block sm:col-span-3">
          <Label htmlFor="filtro-ultima-visita">Última visita</Label>
          <select
            id="filtro-ultima-visita"
            value={ultimaVisitaFiltro}
            onChange={(e) => {
              setUltimaVisitaFiltro(e.target.value)
              setPagina(1)
            }}
            className="h-11 w-full rounded-md border border-gris-300 bg-blanco px-3 text-sm text-gris-900 focus:border-azul-600 focus:outline-none focus:ring-2 focus:ring-azul-100"
          >
            <option value="todos">Todos</option>
            <option value="30">Últimos 30 días</option>
            <option value="90">Últimos 90 días</option>
          </select>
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

      <div className="space-y-2.5 md:hidden">
        {pacientesPagina.length === 0 ? (
          <Card className="p-6 text-center text-sm text-gris-500">
            No se encontraron pacientes con los filtros seleccionados.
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
                  className="shrink-0 text-lg text-azul-600"
                >
                  &rsaquo;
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
                    No se encontraron pacientes con los filtros seleccionados.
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

      <footer className="flex items-center justify-between gap-3 text-xs text-gris-500">
        <p>Mostrando {inicio}–{fin} de {pacientesFiltrados.length} pacientes</p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={paginaActual <= 1}
            onClick={() => setPagina((actual) => Math.max(1, actual - 1))}
          >
            Anterior
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={paginaActual >= totalPaginas}
            onClick={() => setPagina((actual) => Math.min(totalPaginas, actual + 1))}
          >
            Siguiente
          </Button>
        </div>
      </footer>
    </section>
  )
}

export default ListaPacientesPage
