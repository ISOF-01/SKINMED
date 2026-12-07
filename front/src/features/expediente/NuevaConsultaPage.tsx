import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Plus, X } from 'lucide-react'
import { expedienteApi, mensajeDeError } from '@/features/expediente/api'
import { useAsync } from '@/lib/useAsync'
import { aInstante } from '@/lib/zona'
import { Breadcrumb } from '@/features/expediente/componentes/Breadcrumb'
import { Cargando, ErrorCarga } from '@/features/expediente/componentes/Estados'
import { PacienteHeader } from '@/features/expediente/componentes/PacienteHeader'
import { NotaCard } from '@/features/expediente/componentes/NotaCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { formatFecha, parseDecimal, sumarDias } from '@/lib/utils'
import { borrarBorrador, guardarBorrador, leerBorrador } from '@/features/expediente/borrador'
import { errorDeRango } from '@/features/expediente/rangos'
import { TRATAMIENTO } from '@/features/consentimientos/cartas'
import type { Consentimiento, NotaIn } from '@/lib/esquemas'
import type { TipoProcedimiento, Unidad } from '@/features/expediente/tipos'
import { Select } from '@/components/ui/select'

const CATALOGO: Record<TipoProcedimiento, { nombre: string; unidad: Unidad }> = {
  botox: { nombre: TRATAMIENTO.botox, unidad: 'U' },
  relleno: { nombre: TRATAMIENTO.relleno, unidad: 'ml' },
  laser: { nombre: TRATAMIENTO.laser, unidad: 'sesion' },
  otro: { nombre: TRATAMIENTO.otro, unidad: 'sesion' },
}

interface FilaProc {
  key: number
  tipo: TipoProcedimiento
  zona: string
  producto: string
  cantidad: string
}

interface Borrador {
  signos: { ta: string; fc: string; peso: string; temp: string }
  motivo?: string
  texto: string
  diagnostico: string
  indicaciones: string
  procs: FilaProc[]
  revaloracion: string
}

const SIGNOS_NUM = [
  { clave: 'fc', label: 'frecuencia cardiaca', rango: 'frecuencia_cardiaca' },
  { clave: 'peso', label: 'peso', rango: 'peso_kg' },
  { clave: 'temp', label: 'temperatura', rango: 'temperatura_c' },
] as const

export function NuevaConsultaPage() {
  const id = Number(useParams().id)
  // ?corrige=<id>: la consulta es una corrección de esa nota (las notas no se editan, NOM-004).
  const corrigeId = Number(useSearchParams()[0].get('corrige')) || null
  const navigate = useNavigate()
  const datos = useAsync(
    () =>
      Promise.all([
        expedienteApi.paciente(id),
        expedienteApi.consultas(id),
        expedienteApi.consentimientos(id),
        expedienteApi.medicoActual(),
      ]),
    [id],
  )

  const ahora = useMemo(() => new Date(), [])
  const [borrador] = useState(() => leerBorrador<Borrador>(id))
  const [conBorrador, setConBorrador] = useState(borrador !== null)
  const [signos, setSignos] = useState(borrador?.signos ?? { ta: '', fc: '', peso: '', temp: '' })
  const [motivo, setMotivo] = useState(borrador?.motivo ?? '')
  const [texto, setTexto] = useState(borrador?.texto ?? '')
  const [diagnostico, setDiagnostico] = useState(borrador?.diagnostico ?? '')
  const [indicaciones, setIndicaciones] = useState(borrador?.indicaciones ?? '')
  const [procs, setProcs] = useState<FilaProc[]>(
    borrador?.procs ?? (corrigeId ? [] : [{ key: 1, tipo: 'botox', zona: '', producto: '', cantidad: '' }]),
  )
  // Una corrección no programa revaloración salvo que se elija una fecha.
  const [revaloracion, setRevaloracion] = useState(
    borrador?.revaloracion ?? (corrigeId ? '' : sumarDias(ahora, 15)),
  )
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [intentado, setIntentado] = useState(false)

  // Mientras exista un borrador (se creó al ir a firmar o se recuperó), se mantiene al día con cada cambio
  // para que al salir y volver otra vez no reaparezca una versión anterior.
  useEffect(() => {
    if (conBorrador)
      guardarBorrador<Borrador>(id, { signos, motivo, texto, diagnostico, indicaciones, procs, revaloracion })
  }, [conBorrador, id, signos, motivo, texto, diagnostico, indicaciones, procs, revaloracion])

  if (datos.status === 'loading') return <Cargando />
  if (datos.status === 'error') return <ErrorCarga error={datos.error} onReintentar={datos.recargar} />
  const [paciente, anteriores, consentimientos, medico] = datos.data
  // Solo se liga a una nota de este mismo paciente (el backend también lo valida).
  const original = corrigeId ? anteriores.find((n) => n.id === corrigeId) : undefined
  const titulo = original ? 'Registrar corrección' : 'Nueva consulta'

  // El consentimiento se guarda con el mismo nombre de tratamiento (consentimientos/cartas.ts: TRATAMIENTO).
  // Cuenta la carta MÁS RECIENTE de ese tratamiento (la lista viene de la más reciente a la más antigua): si el
  // paciente la rechazó o ya venció (vigente_hasta), no cubre. Es la misma regla que aplica el backend (409).
  const consentimientoDe = (tipo: TipoProcedimiento): Consentimiento | undefined => {
    const c = consentimientos.find((x) => x.tipo === 'tratamiento' && x.tratamiento === TRATAMIENTO[tipo])
    const vigente = c && c.respuesta !== 'rechaza' && (!c.vigente_hasta || new Date(c.vigente_hasta) > new Date())
    return vigente ? c : undefined
  }

  const actualizar = (key: number, cambio: Partial<FilaProc>) =>
    setProcs((ps) => ps.map((p) => (p.key === key ? { ...p, ...cambio } : p)))

  const sinConsentimiento = procs.filter((p) => !consentimientoDe(p.tipo))
  const procsIncompletos = procs.some((p) => !p.zona.trim() || !((parseDecimal(p.cantidad) ?? 0) > 0))
  const errorSigno = (s: (typeof SIGNOS_NUM)[number]) => errorDeRango(s.rango, signos[s.clave])
  const signosInvalidos = SIGNOS_NUM.filter((s) => errorSigno(s) !== null)
  const valido =
    motivo.trim() !== '' && texto.trim() !== '' && !procsIncompletos && sinConsentimiento.length === 0 && signosInvalidos.length === 0
  const formulario = useRef<HTMLFormElement>(null)

  /** Qué le falta a la nota, en palabras del médico (el botón está abajo y los campos pueden quedar fuera de la pantalla). */
  function faltantes(): string {
    const faltan: string[] = []
    if (!motivo.trim()) faltan.push('motivo de consulta')
    if (!texto.trim()) faltan.push('evolución y exploración')
    if (procsIncompletos) faltan.push('zona y cantidad de cada procedimiento')
    if (sinConsentimiento.length > 0) faltan.push('consentimiento firmado de cada procedimiento')
    if (signosInvalidos.length > 0) faltan.push('signos vitales dentro de rango')
    return `Falta: ${faltan.join(', ')}.`
  }

  const irAFirmar = () => {
    guardarBorrador<Borrador>(id, { signos, motivo, texto, diagnostico, indicaciones, procs, revaloracion })
    setConBorrador(true)
    navigate(`/pacientes/${id}/consentimientos`)
  }
  const cancelar = () => {
    borrarBorrador(id)
    navigate(original ? `/pacientes/${id}/consultas` : `/pacientes/${id}`)
  }

  async function guardar(e: FormEvent) {
    e.preventDefault()
    setIntentado(true)
    if (!valido) {
      setError(null)
      // Lleva al primer campo marcado en rojo (tras pintarse los avisos).
      requestAnimationFrame(() => {
        const campo = formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
        campo?.scrollIntoView({ block: 'center' })
        campo?.focus({ preventScroll: true })
      })
      return
    }
    const num = parseDecimal
    const body: NotaIn = {
      motivo: motivo.trim(),
      evolucion: texto.trim(),
      corrige_nota_id: original?.id ?? null,
      diagnostico: diagnostico.trim() || null,
      plan: indicaciones.trim() || null,
      presion_arterial: signos.ta.trim() || null,
      frecuencia_cardiaca: num(signos.fc),
      peso_kg: num(signos.peso),
      temperatura_c: num(signos.temp),
      procedimientos: procs.map((p) => ({
        zona: p.zona.trim(),
        producto: CATALOGO[p.tipo].nombre,
        cantidad: parseDecimal(p.cantidad)!,
        unidad: CATALOGO[p.tipo].unidad,
        // Marca o lote del producto, si se escribió.
        observaciones: p.producto.trim() || null,
      })),
    }
    setEnviando(true)
    setError(null)
    try {
      await expedienteApi.crearConsulta(id, body)
      borrarBorrador(id)
      // La revaloración es una cita de la agenda (a las 10:00 del día elegido, hora local).
      if (revaloracion) {
        try {
          await expedienteApi.programarRevaloracion(id, aInstante(revaloracion, '10:00'))
        } catch {
          /* la nota ya quedó guardada; la cita se puede programar desde la agenda */
        }
      }
      navigate(original ? `/pacientes/${id}/consultas` : `/pacientes/${id}`)
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo guardar la nota. Intenta de nuevo.'))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <>
      <Breadcrumb
        items={[
          { label: 'Pacientes', to: '/pacientes' },
          { label: paciente.folio, to: `/pacientes/${id}` },
          { label: titulo },
        ]}
      />
      <h1 className="mb-5 text-[28px] font-bold">{titulo}</h1>
      <PacienteHeader paciente={paciente} acciones={false} />

      <form
        ref={formulario}
        onSubmit={guardar}
        noValidate
        className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]"
      >
        <div className="flex min-w-0 flex-col gap-6">
          {borrador && (
            <Callout tipo="info" titulo="Recuperamos lo que llevabas escrito">
              Se guardó al ir a firmar el consentimiento. Revísalo antes de guardar la nota.
            </Callout>
          )}
          {corrigeId && !original && (
            <Callout tipo="aviso" titulo={`No se encontró la nota #${corrigeId} de este paciente`}>
              Se guardará como una consulta normal, sin ligarla a otra nota.
            </Callout>
          )}
          {original && (
            <Callout tipo="aviso" titulo={`Corrección de la nota #${original.id}`}>
              La nota del {formatFecha(original.fecha)} no se modifica. Esta nota nueva queda ligada a ella y
              se muestra como su corrección.
            </Callout>
          )}
          <Callout tipo="info" titulo="La nota se guarda una sola vez">
            Después no se puede editar ni borrar. Si hay un error, registra una nota de corrección.
          </Callout>

          <Card>
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              <Field label="Fecha">
                <Input readOnly value={ahora.toLocaleDateString('es-MX')} className="font-mono" />
              </Field>
              <Field label="Hora">
                <Input
                  readOnly
                  value={ahora.toLocaleTimeString('es-MX', {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  })}
                  className="font-mono"
                />
              </Field>
              <Field label="Médico">
                <Input readOnly value={medico.nombre} />
              </Field>
              <Field label="Cédula">
                <Input readOnly value={medico.cedula_profesional ?? 'Sin registrar'} className="font-mono" />
              </Field>
            </div>
            <p className="mt-3 text-xs text-gris-500">Se llenan solos con la sesión del médico (NOM-004).</p>
          </Card>

          <Card>
            <CardTitle className="mb-4">Signos vitales</CardTitle>
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              <Field label="Tensión arterial">
                <Input
                  unidad="mmHg"
                  placeholder="120/80"
                  value={signos.ta}
                  onChange={(e) => setSignos({ ...signos, ta: e.target.value })}
                />
              </Field>
              <Field label="Frec. cardiaca">
                <Input
                  unidad="lpm"
                  inputMode="numeric"
                  value={signos.fc}
                  invalid={errorDeRango('frecuencia_cardiaca', signos.fc) !== null}
                  onChange={(e) => setSignos({ ...signos, fc: e.target.value })}
                />
              </Field>
              <Field label="Peso">
                <Input
                  unidad="kg"
                  inputMode="decimal"
                  value={signos.peso}
                  invalid={errorDeRango('peso_kg', signos.peso) !== null}
                  onChange={(e) => setSignos({ ...signos, peso: e.target.value })}
                />
              </Field>
              <Field label="Temperatura">
                <Input
                  unidad="°C"
                  inputMode="decimal"
                  value={signos.temp}
                  invalid={errorDeRango('temperatura_c', signos.temp) !== null}
                  onChange={(e) => setSignos({ ...signos, temp: e.target.value })}
                />
              </Field>
            </div>
            {signosInvalidos.length > 0 && (
              <p className="mt-2 text-sm text-error">
                Revisa {signosInvalidos.map((x) => `${x.label} (${errorSigno(x)})`).join(', ')}.
              </p>
            )}
          </Card>

          <Card>
            <CardTitle className="mb-4">Nota de evolución</CardTitle>
            <Field label="Motivo de consulta" htmlFor="motivo" requerido className="mb-4">
              <Input
                id="motivo"
                maxLength={500}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                invalid={intentado && !motivo.trim()}
              />
            </Field>
            <Field label="Evolución y exploración" htmlFor="texto" requerido>
              <Textarea
                id="texto"
                rows={4}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                aria-invalid={intentado && !texto.trim()}
                className="aria-invalid:border-error"
              />
            </Field>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <Field label="Diagnóstico">
                <Input value={diagnostico} onChange={(e) => setDiagnostico(e.target.value)} />
              </Field>
              <Field label="Plan e indicaciones">
                <Input value={indicaciones} onChange={(e) => setIndicaciones(e.target.value)} />
              </Field>
            </div>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Procedimientos</CardTitle>
              <span className="text-sm text-gris-700">{procs.length} en esta consulta</span>
            </CardHeader>
            <div className="flex flex-col gap-4">
              {procs.map((p, i) => {
                const firmado = Boolean(consentimientoDe(p.tipo))
                return (
                  <fieldset key={p.key} className="rounded-md border border-gris-100 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <legend className="text-xs font-semibold uppercase tracking-wide text-gris-700">
                        Procedimiento {i + 1}
                      </legend>
                      {firmado ? (
                        <Badge variant="exito">Consentimiento firmado</Badge>
                      ) : (
                        <Badge variant="aviso">Sin consentimiento vigente</Badge>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-3 xl:grid-cols-[1.2fr_1.2fr_1fr_0.9fr_auto] xl:items-end">
                      <Field label="Procedimiento" requerido>
                        <Select
                          value={p.tipo}
                          onChange={(e) => actualizar(p.key, { tipo: e.target.value as TipoProcedimiento })}
                        >
                          {Object.entries(CATALOGO).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v.nombre}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Zona tratada" requerido>
                        <Input
                          value={p.zona}
                          onChange={(e) => actualizar(p.key, { zona: e.target.value })}
                          invalid={intentado && !p.zona.trim()}
                        />
                      </Field>
                      <Field label="Marca o lote">
                        <Input
                          value={p.producto}
                          onChange={(e) => actualizar(p.key, { producto: e.target.value })}
                        />
                      </Field>
                      <Field label="Cantidad" requerido>
                        <Input
                          unidad={CATALOGO[p.tipo].unidad === 'sesion' ? 'ses.' : CATALOGO[p.tipo].unidad}
                          inputMode="decimal"
                          value={p.cantidad}
                          onChange={(e) => actualizar(p.key, { cantidad: e.target.value })}
                          invalid={intentado && !((parseDecimal(p.cantidad) ?? 0) > 0)}
                        />
                      </Field>
                      <Button
                        type="button"
                        variant="icon"
                        size="icon"
                        aria-label={`Quitar procedimiento ${i + 1}`}
                        onClick={() => setProcs((ps) => ps.filter((x) => x.key !== p.key))}
                      >
                        <X />
                      </Button>
                    </div>
                  </fieldset>
                )
              })}
              {sinConsentimiento.map((p) => (
                <Callout
                  key={p.key}
                  tipo="aviso"
                  titulo={`${CATALOGO[p.tipo].nombre} sin consentimiento vigente`}
                  accion={
                    <Button type="button" variant="ghost" size="sm" onClick={irAFirmar}>
                      Firmar en tablet
                    </Button>
                  }
                >
                  No se puede registrar hasta que el paciente firme en la tablet (falta la carta, venció o la rechazó).
                </Callout>
              ))}
              <Button
                type="button"
                variant="ghost"
                className="self-start"
                onClick={() =>
                  setProcs((ps) => [
                    ...ps,
                    {
                      key: Math.max(0, ...ps.map((x) => x.key)) + 1,
                      tipo: 'relleno',
                      zona: '',
                      producto: '',
                      cantidad: '',
                    },
                  ])
                }
              >
                <Plus /> Agregar procedimiento
              </Button>
            </div>
          </Card>

          <Card>
            <CardTitle className="mb-4">Revaloración</CardTitle>
            <Field label="Fecha" ayuda="Sugerida a 15 días." className="max-w-xs">
              <Input
                type="date"
                value={revaloracion}
                onChange={(e) => setRevaloracion(e.target.value)}
                className="font-mono text-rosa-700"
              />
            </Field>
          </Card>

          {error && (
            <Callout tipo="aviso" titulo="No se guardó la nota">
              {error}
            </Callout>
          )}
          {/* Se actualiza mientras se corrige y desaparece cuando ya está todo. */}
          <div role="alert">
            {intentado && !valido && (
              <Callout tipo="aviso" titulo="Revisa la nota antes de guardar">
                {faltantes()}
              </Callout>
            )}
          </div>

          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={cancelar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              {enviando ? 'Guardando…' : 'Guardar nota'}
            </Button>
          </div>
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardTitle className="mb-4">{original ? 'Nota que se corrige' : 'Consulta anterior'}</CardTitle>
            {original ? (
              <NotaCard consulta={original} />
            ) : anteriores[0] ? (
              <NotaCard consulta={anteriores[0]} compacta />
            ) : (
              <p className="text-sm text-gris-500">Primera consulta.</p>
            )}
          </Card>
        </aside>
      </form>
    </>
  )
}
