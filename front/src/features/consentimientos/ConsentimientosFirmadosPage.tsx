import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card } from '@/components/ui/card'
import { expedienteApi } from '@/features/expediente/api'
import { Breadcrumb } from '@/features/expediente/componentes/Breadcrumb'
import { ErrorCarga, EsqueletoExpediente, SkeletonLista, SkeletonTarjeta } from '@/features/expediente/componentes/Estados'
import { ExpedienteTabs } from '@/features/expediente/componentes/ExpedienteTabs'
import { PacienteHeader } from '@/features/expediente/componentes/PacienteHeader'
import { useAsync } from '@/lib/useAsync'
import { cn, formatFecha, formatHora } from '@/lib/utils'
import { backend } from '@/lib/backend'
import { consentimientosApi } from './api'
import { CARTAS } from './cartas'
import { tituloDe, type CartaFirmada, type Tratamiento } from './tipos'
import { Select } from '@/components/ui/select'

/** Una etiqueta "Firmada" no basta: una autorización firmada puede ser un "No". */
function Etiqueta({ carta }: { carta: CartaFirmada }) {
  if (carta.respuesta === 'rechaza') return <Badge variant="aviso">No autorizó</Badge>
  // Cartas de tratamiento: vencen a los CONSENTIMIENTO_VIGENCIA_DIAS del backend ("Otro procedimiento", el mismo día).
  if (carta.vigente_hasta && new Date(carta.vigente_hasta) <= new Date()) return <Badge variant="aviso">Vencida</Badge>
  if (carta.tipo === 'fotografia' && carta.respuesta !== 'acepta') return <Badge>Respuesta no registrada</Badge>
  return <Badge variant="exito">Firmada</Badge>
}

const fechaYHora = (iso: string) => `${formatFecha(iso)} ${formatHora(iso)}`

export function ConsentimientosFirmadosPage() {
  const id = Number(useParams().id)
  const paciente = useAsync(() => expedienteApi.paciente(id), [id])

  if (paciente.status === 'loading')
    return (
      <EsqueletoExpediente pacienteId={id} seccion="Consentimientos" texto="Cargando consentimientos…">
        <SkeletonCartas />
      </EsqueletoExpediente>
    )
  if (paciente.status === 'error') return <ErrorCarga error={paciente.error} onReintentar={paciente.recargar} />

  return (
    <>
      <Breadcrumb
        items={[
          { label: 'Pacientes', to: '/pacientes' },
          { label: paciente.data.folio, to: `/pacientes/${id}` },
          { label: 'Consentimientos' },
        ]}
      />
      <PacienteHeader paciente={paciente.data} />
      <ExpedienteTabs pacienteId={id} />
      <FirmarEnTablet pacienteId={id} />
      <Cartas pacienteId={id} folio={paciente.data.folio} />
    </>
  )
}

/** El médico elige la carta y entrega la tablet al paciente. */
function FirmarEnTablet({ pacienteId }: { pacienteId: number }) {
  const navigate = useNavigate()
  const [tratamiento, setTratamiento] = useState<Tratamiento>('botox')
  return (
    <div className="mt-4 flex flex-wrap items-end justify-end gap-3">
      <label className="text-sm font-semibold">
        <span className="mb-1.5 block">Carta por firmar</span>
        <Select
          contenedor="min-w-64" className="font-normal"
          value={tratamiento}
          onChange={(e) => setTratamiento(e.target.value as Tratamiento)}
        >
          {Object.entries(CARTAS).map(([clave, c]) => (
            <option key={clave} value={clave}>
              {c.procedimiento}
            </option>
          ))}
        </Select>
      </label>
      <Button
        type="button"
        variant="outline"
        // Se firma dentro del modo captura: el médico sale con su contraseña.
        onClick={() => navigate(`/captura/${pacienteId}?tratamiento=${tratamiento}`)}
      >
        Firmar en tablet
      </Button>
    </div>
  )
}

function Cartas({ pacienteId, folio }: { pacienteId: number; folio: string }) {
  const lista = useAsync(() => consentimientosApi.listar(pacienteId), [pacienteId])
  const [elegida, setElegida] = useState<number | null>(null)

  if (lista.status === 'loading') return <SkeletonCartas />
  if (lista.status === 'error') {
    return (
      <Card className="mt-4 flex flex-col items-start gap-4">
        <Callout tipo="aviso" titulo="No se pudieron cargar los consentimientos." className="w-full border-error bg-error-bg">
          {lista.error.message}
        </Callout>
        <Button onClick={lista.recargar}>Reintentar</Button>
      </Card>
    )
  }
  if (lista.data.length === 0) {
    return <Card className="mt-4">Este paciente aún no tiene consentimientos firmados.</Card>
  }

  const activa = lista.data.find((c) => c.id === elegida) ?? lista.data[0]

  return (
    <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <ul aria-label="Cartas firmadas" className="overflow-hidden rounded-lg border border-gris-100 bg-blanco">
        {lista.data.map((c) => (
          <li key={c.id} className="border-b border-gris-100 last:border-0">
            <button
              type="button"
              aria-current={c.id === activa.id}
              onClick={() => setElegida(c.id)}
              className={cn(
                'flex min-h-14 w-full items-center justify-between gap-3 border-l-4 border-transparent px-4 py-3 text-left',
                c.id === activa.id && 'border-azul-600 bg-azul-50',
              )}
            >
              <span className="min-w-0">
                <span className="block text-sm">{tituloDe(c)}</span>
                <span className="block font-mono text-xs text-gris-700">{fechaYHora(c.fecha_firma)}</span>
              </span>
              <span className="shrink-0">
                <Etiqueta carta={c} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {/* key: cada carta empieza con su propia carga y descarga */}
      <Detalle key={activa.id} folio={folio} carta={activa} />
    </div>
  )
}

function Detalle({ folio, carta }: { folio: string; carta: CartaFirmada }) {
  const firma = useAsync(async () => URL.createObjectURL(await backend.consentimientos.firma(carta)), [carta.id])
  const [descarga, setDescarga] = useState<{ estado: 'lista' | 'descargando' | 'error'; mensaje?: string }>({
    estado: 'lista',
  })

  async function descargar() {
    setDescarga({ estado: 'descargando' })
    try {
      await consentimientosApi.descargarPdf(carta, folio)
      setDescarga({ estado: 'lista' })
    } catch (e) {
      setDescarga({ estado: 'error', mensaje: e instanceof Error ? e.message : 'Intenta de nuevo.' })
    }
  }

  return (
    <Card className="flex max-h-[640px] min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="min-w-0 flex-1 basis-60 text-xl font-bold">{tituloDe(carta)}</h2>
        <Button variant="outline" onClick={descargar} disabled={descarga.estado === 'descargando'}>
          {descarga.estado === 'descargando'
            ? 'Descargando…'
            : descarga.estado === 'error'
              ? 'Reintentar descarga'
              : 'Descargar PDF'}
        </Button>
      </div>
      {descarga.estado === 'error' && (
        <Callout tipo="aviso" titulo="No se descargó el PDF." className="border-error bg-error-bg">
          {descarga.mensaje}
        </Callout>
      )}
      <Contenido carta={carta} firma={firma.status === 'ok' ? firma.data : null} firmaError={firma.status === 'error'} />
    </Card>
  )
}

function Contenido({ carta, firma, firmaError }: { carta: CartaFirmada; firma: string | null; firmaError: boolean }) {
  return (
    <div tabIndex={0} aria-label="Texto de la carta" className="min-h-0 flex-1 overflow-y-auto">
      <p className="font-mono text-xs text-gris-700">
        Firmada el {formatFecha(carta.fecha_firma)} a las {formatHora(carta.fecha_firma)}
        {carta.lugar && ` en ${carta.lugar}`} · {carta.medico_nombre}
      </p>
      {carta.texto_carta.split('\n').map((p, i) => (
        <p key={i} className="mt-3 text-sm">
          {p}
        </p>
      ))}
      {carta.tipo === 'fotografia' && (
        <Callout
          tipo={carta.respuesta === 'acepta' ? 'exito' : 'aviso'}
          titulo="Respuesta del paciente:"
          className="mt-4"
        >
          {carta.respuesta === 'rechaza' && 'No autorizo que se tomen fotografías de la zona tratada.'}
          {carta.respuesta === 'acepta' && 'Sí autorizo que se tomen fotografías de la zona tratada.'}
          {carta.respuesta === null && 'No se guardó la respuesta. No la consideres un permiso.'}
        </Callout>
      )}
      <p className="mt-4 text-sm font-semibold">Firma del paciente</p>
      {firma ? (
        <img
          src={firma}
          alt="Firma del paciente"
          className="mt-2 aspect-[624/300] w-full max-w-md rounded-md border border-azul-600 bg-gris-50"
        />
      ) : (
        <p className="mt-2 text-sm text-gris-700">
          {firmaError ? 'No se pudo cargar la imagen de la firma.' : 'Cargando la firma…'}
        </p>
      )}
      {carta.testigos.map((t, i) => (
        <FirmaTestigo key={t.firma_url} numero={i + 1} nombre={t.nombre} url={t.firma_url} />
      ))}
    </div>
  )
}

function FirmaTestigo({ numero, nombre, url }: { numero: number; nombre: string; url: string }) {
  const firma = useAsync(async () => URL.createObjectURL(await backend.consentimientos.firmaTestigo(url)), [url])
  return (
    <>
      <p className="mt-4 text-sm font-semibold">
        Testigo {numero}: <span className="font-normal">{nombre}</span>
      </p>
      {firma.status === 'ok' ? (
        <img
          src={firma.data}
          alt={`Firma del testigo ${numero}`}
          className="mt-2 aspect-[624/300] w-full max-w-md rounded-md border border-gris-300 bg-gris-50"
        />
      ) : (
        <p className="mt-2 text-sm text-gris-700">
          {firma.status === 'error' ? 'No se pudo cargar la imagen de la firma.' : 'Cargando la firma…'}
        </p>
      )}
    </>
  )
}

/** Lista de cartas a la izquierda y la carta abierta a la derecha (mismo acomodo que con datos). */
function SkeletonCartas() {
  return (
    <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <SkeletonLista filas={3} className="p-0 px-4" />
      <SkeletonTarjeta lineas={8} />
    </div>
  )
}
