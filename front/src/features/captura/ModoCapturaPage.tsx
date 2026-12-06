import { useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card } from '@/components/ui/card'
import { Cargando, ErrorCarga } from '@/features/expediente/componentes/Estados'
import { nombreCompleto } from '@/features/expediente/tipos'
import { CARTAS } from '@/features/consentimientos/cartas'
import type { Tratamiento } from '@/features/consentimientos/tipos'
import { backend } from '@/lib/backend'
import type { Paciente, Usuario } from '@/lib/esquemas'
import { useAsync } from '@/lib/useAsync'
import { formatFecha, formatHora, iniciales } from '@/lib/utils'
import { Ficha } from './componentes/Ficha'
import { IndicadorPasos, MarcoCaptura, PieBloqueo } from './componentes/MarcoCaptura'
import { Gracias, Salida } from './componentes/Salida'
import { sesionCaptura, useBloquearAtras, type SesionCaptura } from './sesionCaptura'
import { Select } from '@/components/ui/select'

/**
 * Modo captura (issue #28, propuesta de Carlos Ponce).
 * preparar (médico) → entrega → ficha por pasos → firmas (consentimiento y autorización de fotos)
 * → gracias → salida con la contraseña del médico.
 *
 * Paciente nuevo (/captura/nuevo, botón "Nuevo paciente"): el mismo flujo, pero la ficha empieza vacía y
 * el paciente se da de alta cuando guarda el primer paso (datos generales).
 */
type Pantalla = 'preparar' | 'entrega' | 'ficha' | 'gracias' | 'salida'

const esTratamiento = (v: string | null): v is Tratamiento => v !== null && Object.hasOwn(CARTAS, v)

function pantallaInicial(s: SesionCaptura | null): Pantalla {
  if (!s) return 'preparar'
  // La autorización de fotos regresa aquí al terminar: ya se firmó todo.
  if (s.etapa === 'firmas') return 'gracias'
  return s.etapa
}

export function ModoCapturaPage() {
  const id = Number(useParams().pacienteId)
  const datos = useAsync(() => Promise.all([backend.pacientes.ver(id), backend.auth.yo()]), [id])
  if (datos.status === 'loading') return <Cargando texto="Preparando el modo captura…" />
  if (datos.status === 'error') return <ErrorCarga error={datos.error} onReintentar={datos.recargar} />
  return <ModoCaptura paciente={datos.data[0]} medico={datos.data[1]} />
}

/** "Nuevo paciente": el paciente llena toda su ficha en la tablet. */
export function NuevoPacienteCapturaPage() {
  // Si el paciente ya se dio de alta en esta captura (p. ej. se recargó la página), se sigue con su ficha.
  const [creado] = useState(() => sesionCaptura.leer('nuevo')?.pacienteId)
  const medico = useAsync(() => backend.auth.yo(), [])
  if (creado) return <Navigate to={`/captura/${creado}`} replace />
  if (medico.status === 'loading') return <Cargando texto="Preparando el modo captura…" />
  if (medico.status === 'error') return <ErrorCarga error={medico.error} onReintentar={medico.recargar} />
  return <ModoCaptura paciente={null} medico={medico.data} />
}

function ModoCaptura({ paciente: inicial, medico }: { paciente: Paciente | null; medico: Usuario }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [paciente, setPaciente] = useState(inicial)
  const clave = paciente ? paciente.id : 'nuevo'
  const [sesion, setSesion] = useState(() => sesionCaptura.leer(inicial ? inicial.id : 'nuevo'))
  const [pantalla, setPantalla] = useState<Pantalla>(() => pantallaInicial(sesion))
  // A dónde regresa "Regresar a la pantalla anterior" desde la salida.
  const [anterior, setAnterior] = useState<Pantalla>('entrega')
  const enCaptura = sesion !== null
  useBloquearAtras()

  function actualizar(cambio: Partial<SesionCaptura>) {
    if (!sesion) return
    const nueva = { ...sesion, ...cambio }
    sesionCaptura.guardar(clave, nueva)
    setSesion(nueva)
  }

  function pedirSalida(desde: Pantalla) {
    setAnterior(desde)
    setPantalla('salida')
  }

  /** El paciente nuevo guardó su primer paso: ya tiene expediente y sesión de captura. */
  function pacienteCreado(p: Paciente, sesionId: string) {
    if (!sesion) return
    const nueva: SesionCaptura = { ...sesion, sesionId, etapa: 'ficha' }
    sesionCaptura.guardar(p.id, nueva)
    sesionCaptura.guardar('nuevo', { ...nueva, pacienteId: p.id })
    setPaciente(p)
    setSesion(nueva)
  }

  /** Después de la ficha (o sin ficha): carta elegida y luego la autorización de fotos. */
  function irAFirmas() {
    if (!sesion || !paciente) return
    actualizar({ etapa: 'firmas' })
    const destino = sesion.tratamiento
      ? `/captura/${paciente.id}/consentimiento?tratamiento=${sesion.tratamiento}`
      : `/captura/${paciente.id}/autorizacion-fotos`
    navigate(destino, { replace: true })
  }

  function terminar() {
    if (paciente) sesionCaptura.borrar(paciente.id)
    const nuevo = sesionCaptura.leer('nuevo')
    if (!paciente || nuevo?.pacienteId === paciente.id) sesionCaptura.borrar('nuevo')
    navigate(paciente ? `/pacientes/${paciente.id}` : '/pacientes', { replace: true })
  }

  if (pantalla === 'preparar' || !enCaptura) {
    const pedido = params.get('tratamiento')
    return (
      <Preparar
        paciente={paciente}
        tratamientoInicial={esTratamiento(pedido) ? pedido : null}
        onCancelar={() => navigate(paciente ? `/pacientes/${paciente.id}` : '/pacientes', { replace: true })}
        onCapturarYo={() => navigate('/pacientes/nuevo', { replace: true })}
        onEntregar={(nueva) => {
          sesionCaptura.guardar(clave, nueva)
          setSesion(nueva)
          setPantalla('entrega')
        }}
      />
    )
  }

  if (pantalla === 'salida') {
    return (
      <Salida
        sesionId={sesion.sesionId || null}
        medico={medico}
        onRegresar={() => setPantalla(anterior)}
        onSalir={terminar}
      />
    )
  }

  if (pantalla === 'gracias' && paciente) {
    const partes = [sesion.ficha && 'Tu ficha', sesion.tratamiento && 'tu consentimiento', 'tu autorización de fotos'].filter(Boolean)
    const detalle = `${partes.join(', ').replace(/, ([^,]*)$/, ' y $1').replace(/^t/, 'T')} ${partes.length > 1 ? 'se guardaron' : 'se guardó'} en tu expediente.`
    const ahora = new Date().toISOString()
    return (
      <Gracias
        nombre={paciente.nombre}
        detalle={detalle}
        folio={`${paciente.folio} · ${formatFecha(ahora)} ${formatHora(ahora)}`}
        onEntregar={() => pedirSalida('gracias')}
      />
    )
  }

  if (pantalla === 'ficha') {
    return (
      <Ficha
        sesionId={sesion.sesionId || null}
        paciente={paciente}
        siguienteFirma={sesion.tratamiento ? 'tu consentimiento' : 'tu autorización de fotografías'}
        onCreado={pacienteCreado}
        onSalir={() => pedirSalida('ficha')}
        onTerminar={irAFirmas}
      />
    )
  }

  // Entrega de la tablet (Figma 135:528)
  const hoy = formatFecha(new Date().toISOString())
  return (
    <MarcoCaptura
      paso={null}
      pie={
        <PieBloqueo
          texto="El menú del sistema está bloqueado mientras llenas tu ficha"
          extra={<span className="portrait:hidden">{paciente ? `${paciente.folio} · ${hoy}` : hoy}</span>}
        />
      }
    >
      <div className="flex min-h-full items-center justify-center py-6">
        <Card className="flex w-full max-w-2xl flex-col items-center gap-5 p-10 text-center">
          <span className="flex size-22 items-center justify-center rounded-full bg-rosa-100 font-display text-3xl font-semibold text-rosa-700">
            {paciente ? iniciales(nombreCompleto(paciente)) : <UserPlus className="size-9" aria-hidden />}
          </span>
          <div>
            <h1 className="font-display text-3xl font-semibold">{paciente ? `Hola, ${paciente.nombre}` : '¡Bienvenido(a)!'}</h1>
            <p className="mx-auto mt-2 max-w-md text-gris-700">
              {!paciente
                ? 'Vamos a llenar tu ficha de paciente: tus datos, tus antecedentes y tu firma. Toma unos 5 minutos y puedes regresar a un paso si te equivocas.'
                : sesion.ficha
                  ? 'Vamos a completar tu ficha. Toma unos 5 minutos y puedes regresar a un paso si te equivocas.'
                  : 'Tu médico te pide leer y firmar unos documentos. Toma unos minutos.'}
            </p>
          </div>
          {sesion.ficha && <IndicadorPasos actual={0} />}
          <Button
            className="h-14 px-10 text-base"
            onClick={() => {
              if (sesion.ficha) {
                actualizar({ etapa: 'ficha' })
                setPantalla('ficha')
              } else irAFirmas()
            }}
          >
            Comenzar
          </Button>
          <Button variant="ghost" size="sm" onClick={() => pedirSalida('entrega')}>
            Soy el médico: salir
          </Button>
        </Card>
      </div>
    </MarcoCaptura>
  )
}

/**
 * Pantalla del médico antes de entregar la tablet: elige qué carta firmará el paciente y si
 * revisa su ficha. Al entregar llama a backend.captura.iniciar y guarda el sesion_id.
 * Con un paciente nuevo la ficha es obligatoria y la sesión se abre cuando el paciente guarda sus datos.
 */
function Preparar({
  paciente,
  tratamientoInicial,
  onCancelar,
  onCapturarYo,
  onEntregar,
}: {
  paciente: Paciente | null
  tratamientoInicial: Tratamiento | null
  onCancelar: () => void
  onCapturarYo: () => void
  onEntregar: (s: SesionCaptura) => void
}) {
  const [tratamiento, setTratamiento] = useState<Tratamiento | ''>(tratamientoInicial ?? '')
  const [ficha, setFicha] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const conFicha = ficha || !paciente

  async function entregar() {
    if (enviando) return
    if (!paciente) return onEntregar({ sesionId: '', tratamiento: tratamiento || null, ficha: true, etapa: 'entrega' })
    setEnviando(true)
    setError(null)
    try {
      const { sesion_id } = await backend.captura.iniciar(paciente.id)
      onEntregar({ sesionId: sesion_id, tratamiento: tratamiento || null, ficha, etapa: 'entrega' })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Intenta de nuevo.')
      setEnviando(false)
    }
  }

  return (
    <MarcoCaptura paso={null} pie={<PieBloqueo texto="Al entregar la tablet, solo podrás salir con tu contraseña" />}>
      <div className="flex min-h-full items-center justify-center py-6">
        <Card className="w-full max-w-xl p-8">
          <p className="text-xs font-semibold uppercase tracking-wide text-gris-500">Antes de entregar la tablet</p>
          {paciente ? (
            <>
              <h1 className="mt-1 font-display text-2xl font-semibold">{nombreCompleto(paciente)}</h1>
              <p className="font-mono text-sm text-gris-500">{paciente.folio}</p>
            </>
          ) : (
            <>
              <h1 className="mt-1 font-display text-2xl font-semibold">Paciente nuevo</h1>
              <p className="text-sm text-gris-500">El paciente escribe sus datos; el folio se asigna al guardar el primer paso.</p>
            </>
          )}

          <label className="mt-6 block text-sm font-semibold" htmlFor="carta-captura">
            Carta de consentimiento
          </label>
          <Select
            id="carta-captura"
            contenedor="mt-1.5"
            value={tratamiento}
            onChange={(e) => setTratamiento(e.target.value as Tratamiento | '')}
          >
            <option value="">Sin carta (solo autorización de fotografías)</option>
            {Object.entries(CARTAS).map(([clave, c]) => (
              <option key={clave} value={clave}>
                {c.procedimiento}
              </option>
            ))}
          </Select>

          {paciente && (
            <label className="mt-4 flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" className="size-5 accent-azul-600" checked={ficha} onChange={(e) => setFicha(e.target.checked)} />
              El paciente revisa y completa su ficha
            </label>
          )}
          <p className="mt-1 text-sm text-gris-500">
            Orden: {[conFicha && 'ficha', tratamiento && 'consentimiento', 'autorización de fotos'].filter(Boolean).join(' → ')} → salida con tu contraseña.
          </p>

          {error && (
            <Callout tipo="aviso" titulo="No se pudo iniciar el modo captura." className="mt-4 border-error bg-error-bg">
              {error}
            </Callout>
          )}
          <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
            {!paciente && (
              <Button variant="ghost" className="mr-auto" onClick={onCapturarYo}>
                Prefiero capturarlo yo
              </Button>
            )}
            <Button variant="outline" onClick={onCancelar} disabled={enviando}>
              Cancelar
            </Button>
            <Button onClick={entregar} disabled={enviando}>
              {enviando ? 'Iniciando…' : 'Entregar tablet'}
            </Button>
          </div>
        </Card>
      </div>
    </MarcoCaptura>
  )
}
