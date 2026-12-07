import { useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Segmented } from '@/components/ui/segmented'
import { Cargando, ErrorCarga } from '@/features/expediente/componentes/Estados'
import { expedienteApi } from '@/features/expediente/api'
import { useAsync } from '@/lib/useAsync'
import { nombreCompleto } from '@/features/expediente/tipos'
import { cn } from '@/lib/utils'
import { consentimientosApi } from './api'
import { AUTORIZACION_FOTOS as TEXTO, textoDeAutorizacion } from './cartas'
import { PanelFirma } from './componentes/PanelFirma'
import { PantallaPaciente } from './componentes/PantallaPaciente'
import type { Firma, Respuesta } from './tipos'
import { LUGAR_POR_DEFECTO } from './ConsentimientoFirmaPage'

const OPCIONES: { value: Respuesta; label: string }[] = [
  { value: 'rechaza', label: 'No' },
  { value: 'acepta', label: 'Sí' },
]

/** En horizontal va en la columna izquierda; en vertical, junto a la respuesta. */
function AvisoSinFotos({ className }: { className: string }) {
  return (
    <Callout tipo="aviso" titulo="Sin autorización no se pueden tomar fotos" className={className}>
      El tratamiento sí se puede realizar.
    </Callout>
  )
}

export function AutorizacionFotosPage() {
  const id = Number(useParams().pacienteId)
  const navigate = useNavigate()
  const datos = useAsync(() => expedienteApi.paciente(id), [id])
  // Sin respuesta al empezar: no se registra un "No" que el paciente no eligió.
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null)
  const [firma, setFirma] = useState<Firma>({ estado: 'vacia' })
  const [envio, setEnvio] = useState<'listo' | 'guardando' | 'error'>('listo')
  const [mensaje, setMensaje] = useState('')
  const [firmaReiniciada, setFirmaReiniciada] = useState(false)
  const enviando = useRef(false)

  if (datos.status === 'loading') return <Cargando texto="Cargando la autorización…" />
  if (datos.status === 'error') return <ErrorCarga error={datos.error} onReintentar={datos.recargar} />
  const paciente = datos.data

  const guardando = envio === 'guardando'
  const puedeEnviar = respuesta !== null && firma.estado === 'confirmada' && !guardando

  function elegir(nueva: Respuesta) {
    if (guardando || nueva === respuesta) return
    // La firma respalda una respuesta concreta: si cambia, se firma otra vez.
    if (respuesta !== null && firma.estado !== 'vacia') {
      setFirma({ estado: 'vacia' })
      setFirmaReiniciada(true)
    }
    setRespuesta(nueva)
    setEnvio('listo')
  }

  async function enviar() {
    if (!puedeEnviar || respuesta === null || firma.estado !== 'confirmada' || enviando.current) return
    enviando.current = true
    setEnvio('guardando')
    try {
      await consentimientosApi.guardar(id, {
        tipo: 'fotografia',
        tratamiento: null,
        texto_carta: textoDeAutorizacion(),
        respuesta,
        // El PDF de la autorización tiene el mismo renglón "Lugar" que la carta: que no quede en blanco.
        lugar: LUGAR_POR_DEFECTO,
        firma_base64: firma.imagen,
      })
      // Sigue la salida del modo captura (pantalla de Carlos).
      navigate(`/captura/${id}`, { replace: true })
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : 'Intenta de nuevo o avisa a tu médico.')
      setEnvio('error')
      enviando.current = false
    }
  }

  return (
    <PantallaPaciente
      paso="2 de 2 · Fotografías"
      acciones={
        <Button type="button" className="h-14 px-6 text-base" onClick={enviar} disabled={!puedeEnviar}>
          {guardando ? 'Guardando…' : envio === 'error' ? 'Reintentar' : 'Firmar y terminar'}
        </Button>
      }
    >
      <article className="overflow-y-auto rounded-lg border border-gris-100 bg-blanco p-6 max-sm:shrink-0 max-sm:overflow-visible max-sm:p-4">
        <h1 className="text-2xl font-bold">{TEXTO.encabezado}</h1>
        <p className="mt-3">{TEXTO.proposito}</p>
        <div className="mt-4">
          <h2 className="text-lg font-semibold">Qué se fotografía</h2>
        </div>
        <ul className="mt-2 flex flex-wrap gap-2">
          {TEXTO.zonas.map((z) => (
            <li key={z} className="flex size-24 items-center justify-center rounded-md bg-gris-50 p-2 text-center text-sm">
              {z}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-gris-700">{TEXTO.retiro}</p>
        {respuesta === 'rechaza' && <AvisoSinFotos className="mt-4 portrait:hidden" />}
        {envio === 'error' && (
          <Callout tipo="aviso" titulo="No se pudo guardar." className="mt-4 border-error bg-error-bg">
            {mensaje}
          </Callout>
        )}
      </article>

      <div className="grid max-h-full gap-4 overflow-y-auto rounded-lg border border-gris-100 bg-blanco p-6 landscape:content-start max-sm:max-h-none max-sm:shrink-0 max-sm:overflow-visible max-sm:p-4 sm:portrait:grid-cols-2">
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-gris-700">Paciente</p>
            <p>{nombreCompleto(paciente)}</p>
          </div>
          <div>
            <p className="mb-2">{TEXTO.pregunta}</p>
            {/* Divisor entre opciones: sin respuesta, se debe notar que son dos botones. */}
            <div
              className={cn('[&_button+button]:border-l [&_button+button]:border-gris-300', guardando && 'opacity-50')}
              inert={guardando}
            >
              <Segmented
                ariaLabel={TEXTO.pregunta}
                tamano="grande"
                options={OPCIONES}
                value={respuesta}
                onChange={elegir}
              />
            </div>
          </div>
          {respuesta === 'rechaza' && <AvisoSinFotos className="landscape:hidden" />}
          {firmaReiniciada && firma.estado === 'vacia' && (
            <p role="status" className="text-sm text-aviso">
              Cambiaste tu respuesta. Firma otra vez.
            </p>
          )}
        </div>
        <PanelFirma
          documento="Autorización de fotografías"
          firmante={nombreCompleto(paciente)}
          firma={firma}
          onChange={setFirma}
          bloqueado={guardando}
        />
      </div>
    </PantallaPaciente>
  )
}
