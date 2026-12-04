import { useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { CircleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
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
  const puedeEnviar = leida && firma.estado === 'confirmada' && !guardando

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
        className="overflow-y-auto rounded-lg border border-gris-100 bg-blanco p-6"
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

      <div className="grid max-h-full gap-4 overflow-y-auto rounded-lg border border-gris-100 bg-blanco p-6 portrait:grid-cols-2 landscape:content-start">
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
