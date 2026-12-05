import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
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

/**
 * Modo captura (issue #28, propuesta de Carlos Ponce).
 * preparar (médico) → entrega → ficha por pasos → firmas (consentimiento y autorización de fotos)
 * → gracias → salida con la contraseña del médico.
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

function ModoCaptura({ paciente, medico }: { paciente: Paciente; medico: Usuario }) {
  const id = paciente.id
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [sesion, setSesion] = useState(() => sesionCaptura.leer(id))
  const [pantalla, setPantalla] = useState<Pantalla>(() => pantallaInicial(sesion))
  // A dónde regresa "Regresar a la pantalla anterior" desde la salida.
  const [anterior, setAnterior] = useState<Pantalla>('entrega')
  const enCaptura = sesion !== null
  useBloquearAtras()

  function actualizar(cambio: Partial<SesionCaptura>) {
    if (!sesion) return
    const nueva = { ...sesion, ...cambio }
    sesionCaptura.guardar(id, nueva)
    setSesion(nueva)
  }

  function pedirSalida(desde: Pantalla) {
    setAnterior(desde)
    setPantalla('salida')
  }

  /** Después de la ficha (o sin ficha): carta elegida y luego la autorización de fotos. */
  function irAFirmas() {
    if (!sesion) return
    actualizar({ etapa: 'firmas' })
    const destino = sesion.tratamiento
      ? `/captura/${id}/consentimiento?tratamiento=${sesion.tratamiento}`
      : `/captura/${id}/autorizacion-fotos`
    navigate(destino, { replace: true })
  }

  const nombre = paciente.nombre

  if (pantalla === 'preparar' || !enCaptura) {
    const pedido = params.get('tratamiento')
    return (
      <Preparar
        paciente={paciente}
        tratamientoInicial={esTratamiento(pedido) ? pedido : null}
        onCancelar={() => navigate(`/pacientes/${id}`, { replace: true })}
        onEntregar={(nueva) => {
          sesionCaptura.guardar(id, nueva)
          setSesion(nueva)
          setPantalla('entrega')
        }}
      />
    )
  }

  if (pantalla === 'salida') {
    return (
      <Salida
        sesionId={sesion.sesionId}
        medico={medico}
        onRegresar={() => setPantalla(anterior)}
        onSalir={() => {
          sesionCaptura.borrar(id)
          navigate(`/pacientes/${id}`, { replace: true })
        }}
      />
    )
  }

  if (pantalla === 'gracias') {
    const partes = [sesion.ficha && 'Tu ficha', sesion.tratamiento && 'tu consentimiento', 'tu autorización de fotos'].filter(Boolean)
    const detalle = `${partes.join(', ').replace(/, ([^,]*)$/, ' y $1').replace(/^t/, 'T')} ${partes.length > 1 ? 'se guardaron' : 'se guardó'} en tu expediente.`
    const ahora = new Date().toISOString()
    return (
      <Gracias
        nombre={nombre}
        detalle={detalle}
        folio={`${paciente.folio} · ${formatFecha(ahora)} ${formatHora(ahora)}`}
        onEntregar={() => pedirSalida('gracias')}
      />
    )
  }

  if (pantalla === 'ficha') {
    return (
      <Ficha
        sesionId={sesion.sesionId}
        paciente={paciente}
        siguienteFirma={sesion.tratamiento ? 'tu consentimiento' : 'tu autorización de fotografías'}
        onSalir={() => pedirSalida('ficha')}
        onTerminar={irAFirmas}
      />
    )
  }

  // Entrega de la tablet (Figma 135:528)
  return (
    <MarcoCaptura
      paso={null}
      pie={
        <PieBloqueo
          texto="El menú del sistema está bloqueado mientras llenas tu ficha"
          extra={<span className="portrait:hidden">{`${paciente.folio} · ${formatFecha(new Date().toISOString())}`}</span>}
        />
      }
    >
      <div className="flex min-h-full items-center justify-center py-6">
        <Card className="flex w-full max-w-2xl flex-col items-center gap-5 p-10 text-center">
          <span className="flex size-22 items-center justify-center rounded-full bg-rosa-100 font-display text-3xl font-semibold text-rosa-700">
            {iniciales(nombreCompleto(paciente))}
          </span>
          <div>
            <h1 className="font-display text-3xl font-semibold">Hola, {nombre}</h1>
            <p className="mx-auto mt-2 max-w-md text-gris-700">
              {sesion.ficha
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
 */
function Preparar({
  paciente,
  tratamientoInicial,
  onCancelar,
  onEntregar,
}: {
  paciente: Paciente
  tratamientoInicial: Tratamiento | null
  onCancelar: () => void
  onEntregar: (s: SesionCaptura) => void
}) {
  const [tratamiento, setTratamiento] = useState<Tratamiento | ''>(tratamientoInicial ?? '')
  const [ficha, setFicha] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  async function entregar() {
    if (enviando) return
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
          <h1 className="mt-1 font-display text-2xl font-semibold">{nombreCompleto(paciente)}</h1>
          <p className="font-mono text-sm text-gris-500">{paciente.folio}</p>

          <label className="mt-6 block text-sm font-semibold" htmlFor="carta-captura">
            Carta de consentimiento
          </label>
          <select
            id="carta-captura"
            className="mt-1.5 h-11 w-full rounded-md border border-gris-300 bg-blanco px-3 text-sm"
            value={tratamiento}
            onChange={(e) => setTratamiento(e.target.value as Tratamiento | '')}
          >
            <option value="">Sin carta (solo autorización de fotografías)</option>
            {Object.entries(CARTAS).map(([clave, c]) => (
              <option key={clave} value={clave}>
                {c.procedimiento}
              </option>
            ))}
          </select>

          <label className="mt-4 flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" className="size-5 accent-azul-600" checked={ficha} onChange={(e) => setFicha(e.target.checked)} />
            El paciente revisa y completa su ficha
          </label>
          <p className="mt-1 text-sm text-gris-500">
            Orden: {[ficha && 'ficha', tratamiento && 'consentimiento', 'autorización de fotos'].filter(Boolean).join(' → ')} → salida con tu contraseña.
          </p>

          {error && (
            <Callout tipo="aviso" titulo="No se pudo iniciar el modo captura." className="mt-4 border-error bg-error-bg">
              {error}
            </Callout>
          )}
          <div className="mt-6 flex justify-end gap-3">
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
