import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Callout } from '@/components/ui/callout'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { api } from '@/lib/api'
import { useAsync } from '@/lib/useAsync'
import { pacientesApi } from '@/features/pacientes/api'

type Evento = {
  id: number
  usuario_id: number
  paciente_id: number | null
  accion: string
  tabla: string
  registro_id: number | null
  fecha: string
}
const demo = import.meta.env.VITE_USAR_MOCK === 'true'
const porPagina = 50
const acciones: Record<string, string> = { consulta: 'Consultó', alta: 'Agregó', modificacion: 'Modificó' }
const nombresTabla: ReadonlyMap<string, string> = new Map([
  ['notas_evolucion', 'Nota de evolución'],
  ['sesiones_foto', 'Sesión de fotos'],
  ['historias_clinicas', 'Historia clínica'],
  ['fotografias', 'Fotografía'],
  ['consentimientos', 'Consentimiento'],
  ['pacientes', 'Paciente'],
  ['citas', 'Cita'],
  ['usuarios', 'Usuario'],
])
const formato = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' })
const ejemplos: Evento[] = [
  { id: 3, usuario_id: 1, paciente_id: 142, accion: 'alta', tabla: 'fotografias', registro_id: 3, fecha: '2026-11-16T17:42:00Z' },
  { id: 2, usuario_id: 1, paciente_id: 142, accion: 'consulta', tabla: 'pacientes', registro_id: 142, fecha: '2026-11-16T16:36:00Z' },
  { id: 1, usuario_id: 1, paciente_id: 142, accion: 'modificacion', tabla: 'notas_evolucion', registro_id: 1, fecha: '2026-09-17T19:15:00Z' },
]

export function BitacoraPage() {
  const [paciente, setPaciente] = useState('')
  const [fecha, setFecha] = useState('')
  const [pagina, setPagina] = useState(0)
  const pacientes = useAsync(pacientesApi.listar, [])
  const resultado = useAsync(async () => {
    const offset = pagina * porPagina
    const desde = fecha ? new Date(fecha + 'T00:00:00') : null
    const fin = desde ? new Date(desde) : null
    if (fin) fin.setDate(fin.getDate() + 1)
    const hasta = fin ? new Date(fin.getTime() - 1) : null
    const consulta = new URLSearchParams({ limit: String(porPagina + 1), offset: String(offset) })
    if (paciente) consulta.set('paciente_id', paciente)
    if (desde && hasta) {
      consulta.set('desde', desde.toISOString())
      consulta.set('hasta', hasta.toISOString())
    }
    const filas = demo ? ejemplos.filter(e => (!paciente || e.paciente_id === Number(paciente)) &&
      (!desde || !hasta || (Date.parse(e.fecha) >= +desde && Date.parse(e.fecha) <= +hasta)))
      .slice(offset, offset + porPagina + 1) : await api.get<Evento[]>(`/bitacora?${consulta}`)
    const visibles = filas.slice(0, porPagina)
    const ids = [...new Set(visibles.map(e => e.usuario_id))]
    const nombres = await Promise.all(ids.map(async id => {
      if (demo) return [id, 'Dr. Zaulo Alcaraz'] as const
      const usuario = await api.get<{ nombre: string }>(`/usuarios/${id}`).catch(() => null)
      return [id, usuario?.nombre ?? `Usuario #${id}`] as const
    }))
    return { visibles, usuarios: new Map(nombres), siguiente: filas.length > porPagina }
  }, [paciente, fecha, pagina])

  function nombrePaciente(id: number | null) {
    if (id === null) return '—'
    const persona = pacientes.status === 'ok' ? pacientes.data.find(p => p.id === id) : undefined
    return persona ? `${persona.nombre} ${persona.apellidos}` : `Paciente #${id}`
  }

  return <div className="space-y-5">
    <h1 className="text-3xl font-bold">Bitácora de cambios</h1>
    <Card className="grid gap-4 sm:grid-cols-2">
      <Field label="Paciente">
        <select className="min-h-11 w-full rounded-md border border-gris-300 bg-blanco px-2"
          value={paciente} disabled={pacientes.status !== 'ok'}
          onChange={e => { setPaciente(e.target.value); setPagina(0) }}>
          <option value="">Todos los pacientes</option>
          {pacientes.status === 'ok' && pacientes.data.map(p => <option key={p.id} value={p.id}>{p.nombre} {p.apellidos}</option>)}
        </select>
      </Field>
      <Field label="Fecha"><Input type="date" value={fecha} onChange={e => { setFecha(e.target.value); setPagina(0) }} /></Field>
      {pacientes.status === 'error' && <Callout tipo="aviso" titulo="No se pudo cargar el filtro de pacientes."
        accion={<button className="underline" onClick={pacientes.recargar}>Reintentar</button>} />}
    </Card>
    {resultado.status === 'loading' && <p role="status">Cargando actividad…</p>}
    {resultado.status === 'error' && <Callout tipo="aviso" titulo="No se pudo cargar la bitácora."
      accion={<Button onClick={resultado.recargar}>Reintentar</Button>} />}
    {resultado.status === 'ok' && <Card className="space-y-4">
      <h2 className="text-xl font-semibold">Actividad del expediente</h2>
      {resultado.data.visibles.length === 0 && <p role="status">No hay eventos para los filtros seleccionados.</p>}
      <ul className="divide-y divide-gris-100">
        {resultado.data.visibles.map(evento => <li key={evento.id} className="grid gap-1 py-3 text-sm md:grid-cols-5 md:gap-3 md:[overflow-wrap:anywhere]">
          <time dateTime={evento.fecha}>{formato.format(new Date(evento.fecha))}</time>
          <span>{resultado.data.usuarios.get(evento.usuario_id)}</span>
          <span>{nombrePaciente(evento.paciente_id)}</span>
          <span className="font-semibold text-azul-600">{acciones[evento.accion] ?? evento.accion}</span>
          <span>{nombresTabla.get(evento.tabla) ?? evento.tabla.replaceAll('_', ' ')} {evento.registro_id === null ? '' : `#${evento.registro_id}`}</span>
        </li>)}
      </ul>
      {(pagina > 0 || resultado.data.siguiente) && <div className="flex items-center gap-3">
        <Button disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}>Anterior</Button>
        <span>Página {pagina + 1}</span>
        <Button disabled={!resultado.data.siguiente} onClick={() => setPagina(pagina + 1)}>Siguiente</Button>
      </div>}
    </Card>}
  </div>
}
