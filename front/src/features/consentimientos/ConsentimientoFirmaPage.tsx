import { useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { CircleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Cargando, ErrorCarga } from '@/features/expediente/componentes/Estados'
import { expedienteApi } from '@/features/expediente/api'
import { useAsync } from '@/lib/useAsync'
import { nombreCompleto } from '@/features/expediente/tipos'
import { formatFecha } from '@/lib/utils'
import { consentimientosApi } from './api'
import { CARTAS, ENCABEZADO_CARTA, parrafosDeCarta, textoDeCarta, TRATAMIENTO, type DatosCarta } from './cartas'
import { PanelFirma } from './componentes/PanelFirma'
import { PantallaPaciente } from './componentes/PantallaPaciente'
import type { Firma, Tratamiento } from './tipos'

const esTratamiento = (v: string | null): v is Tratamiento => v !== null && Object.hasOwn(CARTAS, v)

/** Lugar de la carta en papel ("Lugar: ____"): el consultorio está en Los Mochis; se puede cambiar. */
export const LUGAR_POR_DEFECTO = 'Los Mochis, Sinaloa'

interface Testigo {
  nombre: string
  firma: Firma
}
const SIN_TESTIGO: Testigo = { nombre: '', firma: { estado: 'vacia' } }

/** Los testigos son opcionales, pero cada uno lleva nombre y firma confirmada, o ninguno de los dos. */
function estadoDe(t: Testigo): 'vacio' | 'completo' | 'incompleto' {
  const nombre = t.nombre.trim() !== ''
  if (!nombre && t.firma.estado === 'vacia') return 'vacio'
  return nombre && t.firma.estado === 'confirmada' ? 'completo' : 'incompleto'
}

export function ConsentimientoFirmaPage() {
  const id = Number(useParams().pacienteId)
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const pedido = params.get('tratamiento')
  const tratamiento: Tratamiento | null = esTratamiento(pedido) ? pedido : null

  const datos = useAsync(() => Promise.all([expedienteApi.paciente(id), expedienteApi.medicoActual()]), [id])
  const [leida, setLeida] = useState(false)
  const [firma, setFirma] = useState<Firma>({ estado: 'vacia' })
  const [envio, setEnvio] = useState<'listo' | 'guardando' | 'error'>('listo')
  const [mensaje, setMensaje] = useState('')
  const [lugar, setLugar] = useState(LUGAR_POR_DEFECTO)
  const [testigos, setTestigos] = useState<[Testigo, Testigo]>([SIN_TESTIGO, SIN_TESTIGO])
  const dudas = useRef<HTMLDialogElement>(null)
  const enviando = useRef(false)

  // Nunca se cae en otra carta por omisión: el paciente firmaría algo que el médico no eligió.
  if (tratamiento === null) {
    return (
      <PantallaPaciente paso="Consentimiento" acciones={null}>
        <div className="col-span-full">
          <Callout tipo="aviso" titulo="Carta no encontrada" className="border-error bg-error-bg">
            Avisa a tu médico.
          </Callout>
        </div>
      </PantallaPaciente>
    )
  }
  const carta = CARTAS[tratamiento]
  const nombreTratamiento = TRATAMIENTO[tratamiento]

  if (datos.status === 'loading') return <Cargando texto="Cargando tu carta…" />
  if (datos.status === 'error') return <ErrorCarga error={datos.error} onReintentar={datos.recargar} />
  const [paciente, medico] = datos.data
  const datosCarta: DatosCarta = {
    paciente: nombreCompleto(paciente),
    medico: medico.nombre,
    cedula: medico.cedula_profesional,
    tratamiento: nombreTratamiento,
  }

  const guardando = envio === 'guardando'
  const testigosListos = testigos.every((t) => estadoDe(t) !== 'incompleto')
  const puedeEnviar = leida && firma.estado === 'confirmada' && testigosListos && !guardando

  const cambiarTestigo = (i: 0 | 1, cambio: Partial<Testigo>) =>
    setTestigos((ts) => {
      const nuevos: [Testigo, Testigo] = [ts[0], ts[1]]
      nuevos[i] = { ...ts[i], ...cambio }
      return nuevos
    })

  /** Solo se envían los testigos completos: nombre y firma confirmada. */
  const [t1, t2] = testigos.map((t) =>
    t.firma.estado === 'confirmada' && estadoDe(t) === 'completo'
      ? { nombre: t.nombre.trim(), firma: t.firma.imagen }
      : null,
  )

  async function enviar() {
    if (!puedeEnviar || firma.estado !== 'confirmada' || enviando.current) return
    enviando.current = true
    setEnvio('guardando')
    try {
      await consentimientosApi.guardar(id, {
        tipo: 'tratamiento',
        tratamiento: nombreTratamiento,
        texto_carta: textoDeCarta(datosCarta),
        respuesta: 'acepta',
        firma_base64: firma.imagen,
        lugar: lugar.trim() || null,
        testigo1_nombre: t1?.nombre ?? null,
        testigo1_firma_base64: t1?.firma ?? null,
        testigo2_nombre: t2?.nombre ?? null,
        testigo2_firma_base64: t2?.firma ?? null,
      })
      // replace: el botón "Atrás" no regresa a una carta ya firmada.
      navigate(`/captura/${id}/autorizacion-fotos${window.location.search}`, { replace: true })
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : 'Intenta de nuevo o avisa a tu médico.')
      setEnvio('error')
      enviando.current = false
    }
  }

  return (
    <PantallaPaciente
      paso="1 de 2 · Consentimiento"
      acciones={
        <>
          {/* En la barra inferior: siempre se ve y no empuja la firma fuera del panel. */}
          {envio === 'error' && (
            <p
              role="alert"
              className="mr-auto flex min-h-14 min-w-0 items-center gap-3 rounded-md border-l-4 border-error bg-error-bg px-4 py-2 text-sm"
            >
              <CircleAlert className="size-5 shrink-0 text-error" aria-hidden />
              <span>
                <strong>No se pudo guardar.</strong> {mensaje}
              </span>
            </p>
          )}
          <Button
            type="button"
            variant="outline"
            className="h-14 px-6 text-base"
            onClick={() => dudas.current?.showModal()}
            disabled={guardando}
          >
            Tengo dudas
          </Button>
          <Button type="button" className="h-14 px-6 text-base" onClick={enviar} disabled={!puedeEnviar}>
            {guardando ? 'Guardando…' : envio === 'error' ? 'Reintentar' : 'Firmar y continuar'}
          </Button>
        </>
      }
    >
      <article
        tabIndex={0}
        aria-label="Carta de consentimiento"
        className="overflow-y-auto rounded-lg border border-gris-100 bg-blanco p-6 max-sm:shrink-0 max-sm:overflow-visible max-sm:p-4"
      >
        <h1 className="text-2xl font-bold">{ENCABEZADO_CARTA.titulo}</h1>
        <p className="mt-1 font-semibold">{ENCABEZADO_CARTA.subtitulo}</p>
        <p className="mt-2 font-mono text-sm text-gris-700">
          {carta.procedimiento} · {paciente.folio} · {formatFecha(new Date().toISOString())}
        </p>
        {parrafosDeCarta(datosCarta).map((texto, i) => (
          <p key={i} className="mt-3 leading-relaxed">
            {texto}
          </p>
        ))}
      </article>

      <div className="grid max-h-full gap-4 overflow-y-auto rounded-lg border border-gris-100 bg-blanco p-6 landscape:content-start max-sm:max-h-none max-sm:shrink-0 max-sm:overflow-visible max-sm:p-4 sm:portrait:grid-cols-2">
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-gris-700">Paciente</p>
            <p>{nombreCompleto(paciente)}</p>
          </div>
          <label className="flex min-h-14 cursor-pointer items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="size-6 shrink-0 accent-azul-600"
              checked={leida}
              onChange={(e) => setLeida(e.target.checked)}
              disabled={guardando}
            />
            Leí la carta y el médico respondió mis dudas.
          </label>
          <Field label="Lugar">
            <Input
              value={lugar}
              onChange={(e) => setLugar(e.target.value)}
              maxLength={150}
              className="h-14 text-base"
              disabled={guardando}
            />
          </Field>
          {firma.estado === 'confirmada' && !leida && (
            <p role="status" className="flex gap-2 rounded-md bg-aviso-bg p-3 text-sm">
              <CircleAlert className="size-5 shrink-0 text-aviso" aria-hidden />
              <span>
                <strong>Falta un paso.</strong> Marca que leíste la carta.
              </span>
            </p>
          )}
        </div>
        <PanelFirma
          documento="Consentimiento informado"
          firmante={nombreCompleto(paciente)}
          firma={firma}
          onChange={setFirma}
          bloqueado={guardando}
        />
        {([0, 1] as const).map((i) => (
          <SeccionTestigo
            key={i}
            numero={i + 1}
            testigo={testigos[i]}
            onChange={(cambio) => cambiarTestigo(i, cambio)}
            bloqueado={guardando}
          />
        ))}
      </div>

      <dialog
        ref={dudas}
        aria-labelledby="dudas-titulo"
        className="m-auto w-[400px] max-w-[calc(100%-48px)] rounded-lg bg-blanco backdrop:bg-gris-900/25"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      >
        <div className="flex flex-col gap-4 p-6">
          <div className="rounded-md border-l-4 border-azul-600 bg-azul-50 p-4 text-sm">
            <p id="dudas-titulo" className="font-semibold">
              Avisa a tu médico
            </p>
            <p className="mt-0.5 text-gris-700">Tu médico resolverá tus dudas antes de que firmes.</p>
          </div>
          <Button type="button" variant="outline" className="h-14 text-base" onClick={() => dudas.current?.close()}>
            Volver a la carta
          </Button>
        </div>
      </dialog>
    </PantallaPaciente>
  )
}

/** Testigo de la carta en papel ("NOMBRE Y FIRMA DEL TESTIGO"). Opcional: nombre y firma, o nada. */
function SeccionTestigo({
  numero,
  testigo,
  onChange,
  bloqueado,
}: {
  numero: number
  testigo: Testigo
  onChange: (cambio: Partial<Testigo>) => void
  bloqueado: boolean
}) {
  const estado = estadoDe(testigo)
  return (
    <>
      <div className="flex flex-col gap-3 border-t border-gris-100 pt-4">
        <Field label={`Testigo ${numero} (opcional)`}>
          <Input
            value={testigo.nombre}
            onChange={(e) => onChange({ nombre: e.target.value })}
            placeholder="Nombre completo del testigo"
            maxLength={150}
            autoComplete="off"
            className="h-14 text-base"
            disabled={bloqueado}
            invalid={estado === 'incompleto' && testigo.nombre.trim() === ''}
          />
        </Field>
        {estado === 'incompleto' && (
          <p role="status" className="flex gap-2 rounded-md bg-aviso-bg p-3 text-sm">
            <CircleAlert className="size-5 shrink-0 text-aviso" aria-hidden />
            <span>
              <strong>Falta un paso.</strong>{' '}
              {testigo.nombre.trim() === ''
                ? 'Escribe el nombre del testigo.'
                : 'El testigo debe firmar y confirmar su firma.'}{' '}
              Si no hay testigo, deja vacíos el nombre y la firma.
            </span>
          </p>
        )}
      </div>
      <div className="portrait:border-t portrait:border-gris-100 portrait:pt-4">
        <PanelFirma
          titulo={`Firma del testigo ${numero}`}
          documento="Consentimiento informado"
          firmante={testigo.nombre.trim() || `Testigo ${numero}`}
          firma={testigo.firma}
          onChange={(firma) => onChange({ firma })}
          bloqueado={bloqueado}
        />
      </div>
    </>
  )
}
