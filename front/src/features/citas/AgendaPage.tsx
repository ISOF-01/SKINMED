import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ChevronLeft, ChevronRight, Mail, MailCheck, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Segmented } from '@/components/ui/segmented'
import { ErrorCarga, SkeletonLista } from '@/features/expediente/componentes/Estados'
import { mensajeDeError } from '@/lib/api'
import { backend } from '@/lib/backend'
import type { Cita, CitaUpdate } from '@/lib/esquemas'
import { useAsync } from '@/lib/useAsync'
import { cn } from '@/lib/utils'
import { aInstante, diaCorto, diaEnZona, diaLargo, horaEnZona, lunesDe, rangoDias, sumarDiasA } from '@/lib/zona'
import { BadgeEstado, BadgeTipo } from './componentes'
import { usePacientes } from './nombres'
import { Select } from '@/components/ui/select'

type Vista = 'dia' | 'semana'

/** Agenda de citas (issue #27): vista por día y por semana, crear, atender, cancelar y reprogramar. */
export function AgendaPage() {
  const hoy = diaEnZona()
  const [vista, setVista] = useState<Vista>('dia')
  const [dia, setDia] = useState(hoy)
  const [nueva, setNueva] = useState(false)
  const [aviso, setAviso] = useState<{ tipo: 'exito' | 'aviso' | 'error'; texto: string } | null>(null)
  const [enviando, setEnviando] = useState(false)
  const pacientes = usePacientes()
  // Recordatorios por Gmail: opcionales. Si el consultorio no configuró Gmail, no se ofrecen.
  const configuracion = useAsync(() => backend.citas.recordatoriosConfiguracion(), [])
  const conRecordatorios = configuracion.status === 'ok' && configuracion.data.activos

  const inicio = vista === 'dia' ? dia : lunesDe(dia)
  const dias = vista === 'dia' ? 1 : 7
  const citas = useAsync(() => backend.citas.listar({ ...rangoDias(inicio, dias), limit: 500 }), [inicio, dias])

  const mover = (sentido: number) => setDia(sumarDiasA(dia, sentido * dias))
  const titulo =
    vista === 'dia' ? diaLargo(dia, true) : `Semana del ${diaLargo(inicio)} al ${diaLargo(sumarDiasA(inicio, 6), true)}`
  const programadas = citas.status === 'ok' ? citas.data.filter((c) => c.estado === 'programada').length : 0

  /** Recordatorios por Gmail de las citas de las próximas 24 h que aún no lo tienen. */
  async function enviarRecordatorios() {
    setEnviando(true)
    setAviso(null)
    try {
      const r = await backend.citas.enviarRecordatorios()
      const partes = [
        r.enviados === 1 ? '1 recordatorio enviado' : `${r.enviados} recordatorios enviados`,
        r.sin_correo > 0 && `${r.sin_correo} sin correo del paciente`,
        r.fallidos > 0 && `${r.fallidos} no se pudieron enviar`,
      ].filter(Boolean)
      setAviso({
        tipo: r.fallidos > 0 || r.sin_correo > 0 ? 'aviso' : 'exito',
        texto: r.enviados + r.sin_correo + r.fallidos === 0 ? 'No hay recordatorios pendientes para las próximas 24 horas.' : `${partes.join(' · ')}.`,
      })
      if (r.enviados > 0) citas.recargar()
    } catch (e) {
      setAviso({ tipo: 'error', texto: mensajeDeError(e, 'No se pudieron enviar los recordatorios.') })
    } finally {
      setEnviando(false)
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-[1200px] flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Agenda</h1>
          <p className="text-sm text-gris-500 first-letter:uppercase">
            {titulo}
            {citas.status === 'ok' && ` · ${programadas} ${programadas === 1 ? 'programada' : 'programadas'}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {conRecordatorios && (
            <Button variant="outline" onClick={enviarRecordatorios} disabled={enviando}>
              <Mail aria-hidden /> {enviando ? 'Enviando…' : 'Enviar recordatorios'}
            </Button>
          )}
          <Button onClick={() => setNueva(true)}>
            <Plus aria-hidden /> Nueva cita
          </Button>
        </div>
      </header>

      {aviso && (
        <Callout
          tipo={aviso.tipo === 'exito' ? 'exito' : 'aviso'}
          titulo={aviso.tipo === 'error' ? 'No se enviaron los recordatorios' : 'Recordatorios por correo'}
          className={aviso.tipo === 'error' ? 'border-error bg-error-bg' : undefined}
        >
          {aviso.texto}
        </Callout>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          ariaLabel="Vista de la agenda"
          value={vista}
          onChange={setVista}
          options={[
            { value: 'dia', label: 'Día' },
            { value: 'semana', label: 'Semana' },
          ]}
        />
        <div className="flex items-center gap-1">
          <Button variant="icon" size="icon" aria-label={vista === 'dia' ? 'Día anterior' : 'Semana anterior'} onClick={() => mover(-1)}>
            <ChevronLeft aria-hidden />
          </Button>
          <Button variant="outline" onClick={() => setDia(hoy)} disabled={dia === hoy}>
            Hoy
          </Button>
          <Button variant="icon" size="icon" aria-label={vista === 'dia' ? 'Día siguiente' : 'Semana siguiente'} onClick={() => mover(1)}>
            <ChevronRight aria-hidden />
          </Button>
        </div>
        <Input
          type="date"
          aria-label="Ir a la fecha"
          className="w-44 font-mono"
          value={dia}
          onChange={(e) => e.target.value && setDia(e.target.value)}
        />
      </div>

      {nueva && (
        <NuevaCita
          pacientes={pacientes}
          diaInicial={dia < hoy ? hoy : dia}
          onCancelar={() => setNueva(false)}
          onCreada={(c) => {
            setNueva(false)
            setDia(diaEnZona(c.fecha_hora))
            citas.recargar()
          }}
        />
      )}

      {citas.status === 'loading' && <SkeletonLista filas={4} />}
      {citas.status === 'error' && <ErrorCarga error={citas.error} onReintentar={citas.recargar} />}
      {citas.status === 'ok' &&
        (vista === 'dia' ? (
          <ListaDia
            citas={citas.data}
            nombre={pacientes.nombre}
            onCambio={citas.recargar}
            onRecordatorio={(quien) => setAviso({ tipo: 'exito', texto: `Recordatorio enviado al correo de ${quien}.` })}
            conRecordatorios={conRecordatorios}
          />
        ) : (
          <div className="grid gap-3 landscape:grid-cols-7">
            {Array.from({ length: 7 }, (_, i) => sumarDiasA(inicio, i)).map((d) => {
              const delDia = citas.data.filter((c) => diaEnZona(c.fecha_hora) === d)
              return (
                <Card key={d} className={cn('flex min-h-32 flex-col gap-2 p-3', d === hoy && 'border-azul-600')}>
                  <button
                    type="button"
                    onClick={() => {
                      setDia(d)
                      setVista('dia')
                    }}
                    className="text-left text-sm font-semibold capitalize hover:text-azul-700"
                  >
                    {diaCorto(d)}
                  </button>
                  {delDia.length === 0 && <p className="text-xs text-gris-500">Sin citas</p>}
                  {delDia.map((c) => (
                    <div
                      key={c.id}
                      className={cn(
                        'rounded-md px-2 py-1.5 text-xs',
                        c.tipo === 'revaloracion' ? 'bg-azul-50' : 'bg-gris-50',
                        c.estado === 'cancelada' && 'text-gris-500 line-through',
                      )}
                    >
                      <span className="font-mono">{horaEnZona(c.fecha_hora)}</span>{' '}
                      <span className="font-semibold">{pacientes.nombre(c.paciente_id)}</span>
                    </div>
                  ))}
                </Card>
              )
            })}
          </div>
        ))}
    </section>
  )
}

function ListaDia({
  citas,
  nombre,
  onCambio,
  onRecordatorio,
  conRecordatorios,
}: {
  citas: Cita[]
  nombre: (id: number) => string
  onCambio: () => void
  onRecordatorio: (nombre: string) => void
  conRecordatorios: boolean
}) {
  if (citas.length === 0) return <Card className="p-8 text-center text-sm text-gris-500">No hay citas este día.</Card>
  return (
    <Card className="divide-y divide-gris-100 p-0">
      {citas.map((c) => (
        <FilaCita key={c.id} cita={c} nombre={nombre(c.paciente_id)} onCambio={onCambio} onRecordatorio={onRecordatorio} conRecordatorios={conRecordatorios} />
      ))}
    </Card>
  )
}

function FilaCita({
  cita,
  nombre,
  onCambio,
  onRecordatorio,
  conRecordatorios,
}: {
  cita: Cita
  nombre: string
  onCambio: () => void
  onRecordatorio: (nombre: string) => void
  conRecordatorios: boolean
}) {
  const [reprogramar, setReprogramar] = useState(false)
  const [fecha, setFecha] = useState(diaEnZona(cita.fecha_hora))
  const [hora, setHora] = useState(horaEnZona(cita.fecha_hora))
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [confirmarCancelar, setConfirmarCancelar] = useState(false)
  const futura = new Date(cita.fecha_hora).getTime() > Date.now()
  // Una cita de un día que todavía no llega no puede estar atendida (el backend también lo rechaza).
  const yaLlego = diaEnZona(cita.fecha_hora) <= diaEnZona()

  async function recordar() {
    setGuardando(true)
    setError(null)
    try {
      await backend.citas.enviarRecordatorio(cita.id)
      // El aviso va arriba en la Agenda: la lista se recarga y un aviso en la fila se perdería.
      onRecordatorio(nombre)
      onCambio()
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo enviar el recordatorio.'))
    } finally {
      setGuardando(false)
    }
  }

  async function cambiar(cambios: CitaUpdate) {
    setGuardando(true)
    setError(null)
    try {
      await backend.citas.editar(cita.id, cambios)
      setReprogramar(false)
      setConfirmarCancelar(false)
      onCambio()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Intenta de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className={cn('w-14 font-mono text-base', cita.estado === 'cancelada' && 'text-gris-500 line-through')}>
          {horaEnZona(cita.fecha_hora)}
        </span>
        {/* En teléfono el nombre ocupa la fila; las etiquetas y acciones bajan, alineadas con el nombre. */}
        <div className="min-w-0 flex-1 basis-48">
          <Link to={`/pacientes/${cita.paciente_id}`} className="font-semibold hover:text-azul-700">
            {nombre}
          </Link>
          {cita.notas && <p className="truncate text-sm text-gris-500">{cita.notas}</p>}
          {cita.recordatorio_enviado && cita.estado === 'programada' && (
            <p className="flex items-center gap-1 text-xs text-exito">
              <MailCheck className="size-3.5" aria-hidden /> Recordatorio enviado
            </p>
          )}
        </div>
        <div className="flex gap-2 max-sm:w-full max-sm:pl-[4.25rem]">
          <BadgeTipo tipo={cita.tipo} />
          <BadgeEstado estado={cita.estado} />
        </div>
        {cita.estado === 'programada' && (
          <div className="flex flex-wrap gap-1 max-sm:-ml-3 max-sm:w-[calc(100%+0.75rem)]">
            {yaLlego && (
              <Button size="sm" variant="ghost" disabled={guardando} onClick={() => cambiar({ estado: 'atendida' })}>
                Atendida
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              disabled={guardando}
              onClick={() => {
                setConfirmarCancelar(false)
                setReprogramar((v) => !v)
              }}
            >
              Reprogramar
            </Button>
            {futura && conRecordatorios && (
              <Button size="sm" variant="ghost" disabled={guardando} onClick={recordar}>
                <Mail aria-hidden /> {cita.recordatorio_enviado ? 'Reenviar' : 'Recordatorio'}
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              className="text-error hover:bg-error-bg"
              disabled={guardando}
              onClick={() => {
                setReprogramar(false)
                setConfirmarCancelar(true)
              }}
            >
              Cancelar
            </Button>
          </div>
        )}
      </div>
      {confirmarCancelar && (
        <div role="alertdialog" aria-label="Confirmar cancelación" className="flex flex-wrap items-center gap-3 rounded-md bg-error-bg p-3">
          <p className="flex-1 text-sm">
            ¿Cancelar la cita de <strong>{nombre}</strong> del {diaCorto(diaEnZona(cita.fecha_hora))} a las {horaEnZona(cita.fecha_hora)}? No se puede
            deshacer; si fue un error, agenda una nueva.
          </p>
          <Button size="sm" variant="outline" onClick={() => setConfirmarCancelar(false)} disabled={guardando}>
            No, dejarla
          </Button>
          <Button size="sm" variant="destructive" onClick={() => cambiar({ estado: 'cancelada' })} disabled={guardando}>
            {guardando ? 'Cancelando…' : 'Sí, cancelar'}
          </Button>
        </div>
      )}
      {reprogramar && (
        <form
          className="flex flex-wrap items-end gap-3 rounded-md bg-gris-50 p-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (fecha && hora) cambiar({ fecha_hora: aInstante(fecha, hora) })
          }}
        >
          <Field label="Nueva fecha">
            <Input type="date" className="font-mono" min={diaEnZona()} value={fecha} onChange={(e) => setFecha(e.target.value)} required />
          </Field>
          <Field label="Hora">
            <Input type="time" className="font-mono" value={hora} onChange={(e) => setHora(e.target.value)} required />
          </Field>
          <Button type="submit" disabled={guardando}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setReprogramar(false)} disabled={guardando}>
            Cancelar
          </Button>
        </form>
      )}
      {error && <Callout tipo="aviso" titulo="No se pudo completar." className="border-error bg-error-bg">{error}</Callout>}
    </div>
  )
}

function NuevaCita({
  pacientes,
  diaInicial,
  onCancelar,
  onCreada,
}: {
  pacientes: ReturnType<typeof usePacientes>
  diaInicial: string
  onCancelar: () => void
  onCreada: (c: Cita) => void
}) {
  const [pacienteId, setPacienteId] = useState('')
  const [fecha, setFecha] = useState(diaInicial)
  const [hora, setHora] = useState(() => horaSugerida(diaInicial))
  const [tipo, setTipo] = useState<Cita['tipo']>('consulta')
  const [notas, setNotas] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const activos =
    pacientes.lista.status === 'ok'
      ? pacientes.lista.data.filter((p) => p.activo).sort((a, b) => `${a.nombre} ${a.apellidos}`.localeCompare(`${b.nombre} ${b.apellidos}`, 'es'))
      : []

  async function crear(e: FormEvent) {
    e.preventDefault()
    if (!pacienteId || !fecha || !hora || guardando) return setError('Elige paciente, fecha y hora.')
    setGuardando(true)
    setError(null)
    try {
      const cita = await backend.citas.crear({
        paciente_id: Number(pacienteId),
        // ISO en UTC calculado desde la hora de Culiacán.
        fecha_hora: aInstante(fecha, hora),
        tipo,
        notas: notas.trim() || null,
      })
      onCreada(cita)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Intenta de nuevo.')
      setGuardando(false)
    }
  }

  return (
    <Card className="p-5">
      <h2 className="font-display text-lg font-semibold">Nueva cita</h2>
      <form onSubmit={crear} className="mt-3 grid gap-4 landscape:grid-cols-4 portrait:grid-cols-2">
        <Field label="Paciente" requerido className="col-span-2">
          <Select value={pacienteId} onChange={(e) => setPacienteId(e.target.value)}>
            <option value="">{pacientes.lista.status === 'loading' ? 'Cargando pacientes…' : 'Selecciona un paciente'}</option>
            {activos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre} {p.apellidos} · {p.folio}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Fecha" requerido>
          <Input
            type="date"
            className="font-mono"
            min={diaEnZona()}
            value={fecha}
            onChange={(e) => {
              setFecha(e.target.value)
              setHora(horaSugerida(e.target.value))
            }}
          />
        </Field>
        <Field label="Hora" requerido>
          <Input type="time" className="font-mono" value={hora} onChange={(e) => setHora(e.target.value)} />
        </Field>
        <div>
          <p className="mb-1.5 text-sm font-semibold">Tipo</p>
          <Segmented
            ariaLabel="Tipo de cita"
            value={tipo}
            onChange={setTipo}
            options={[
              { value: 'consulta', label: 'Consulta' },
              { value: 'revaloracion', label: 'Revaloración' },
            ]}
          />
        </div>
        <Field label="Notas" className="landscape:col-span-3">
          <Input value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Opcional" />
        </Field>
        {error && (
          <Callout tipo="aviso" titulo="No se pudo crear la cita." className="col-span-full border-error bg-error-bg">
            {error}
          </Callout>
        )}
        <div className="col-span-full flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={onCancelar} disabled={guardando}>
            Cancelar
          </Button>
          <Button type="submit" disabled={guardando}>
            {guardando ? 'Guardando…' : 'Agendar cita'}
          </Button>
        </div>
      </form>
    </Card>
  )
}

/** 10:00 para otro día; hoy, la siguiente hora en punto (a las 22:20 no se sugiere 10:00, que ya pasó). */
function horaSugerida(dia: string): string {
  if (dia !== diaEnZona()) return '10:00'
  const [h] = horaEnZona(new Date().toISOString()).split(':').map(Number)
  return h < 10 ? '10:00' : `${String(Math.min(h + 1, 23)).padStart(2, '0')}:00`
}
