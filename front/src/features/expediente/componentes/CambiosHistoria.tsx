import { History } from 'lucide-react'
import { Callout } from '@/components/ui/callout'
import { Card, CardTitle } from '@/components/ui/card'
import { backend } from '@/lib/backend'
import type { HistoriaClinica, HistoriaVersion } from '@/lib/esquemas'
import { useAsync } from '@/lib/useAsync'
import { formatFecha, formatHora } from '@/lib/utils'
import { SkeletonTarjeta } from './Estados'

/**
 * Cambios anteriores de la historia clínica (GET /pacientes/{id}/historia-clinica/versiones).
 * Cada versión guarda cómo estaba la historia ANTES de un cambio; lo que quedó DESPUÉS es la versión
 * siguiente (o la historia actual, para el cambio más reciente). Solo se muestran los campos que cambiaron.
 */

const ETIQUETAS: Record<string, string> = {
  padecimiento_actual: 'Padecimiento actual',
  heredofamiliares: 'Antecedentes heredofamiliares',
  patologicos: 'Antecedentes personales patológicos',
  no_patologicos: 'Antecedentes no patológicos',
  gineco_obstetricos: 'Antecedentes gineco-obstétricos',
  antecedentes_heredofamiliares: 'Observaciones heredofamiliares',
  antecedentes_patologicos: 'Observaciones patológicos',
  antecedentes_no_patologicos: 'Observaciones no patológicos',
  antecedentes_gineco_obstetricos: 'Observaciones gineco-obstétricos',
  presion_arterial: 'Tensión arterial',
  presion_arterial_derecha: 'Tensión arterial (brazo derecho)',
  presion_arterial_izquierda: 'Tensión arterial (brazo izquierdo)',
  frecuencia_cardiaca: 'Frecuencia cardiaca',
  frecuencia_respiratoria: 'Frecuencia respiratoria',
  temperatura_c: 'Temperatura (°C)',
  peso_kg: 'Peso (kg)',
  talla_cm: 'Talla (cm)',
  exploracion_fisica: 'Exploración física',
  exploracion_sistemas: 'Exploración por sistemas',
  fototipo: 'Fototipo',
  tipo_piel: 'Tipo de piel',
  diagnostico: 'Diagnóstico',
  plan_tratamiento: 'Plan de tratamiento',
  pronostico: 'Pronóstico',
}

/** 'abuela_materna' -> 'Abuela materna' para las claves de los antecedentes que no tienen etiqueta propia. */
const humano = (clave: string) => {
  const t = clave.replace(/_/g, ' ')
  return t.charAt(0).toUpperCase() + t.slice(1)
}
const etiqueta = (campo: string) => ETIQUETAS[campo] ?? humano(campo)

const vacio = (v: unknown): boolean =>
  v === null ||
  v === undefined ||
  (typeof v === 'string' && v.trim() === '') ||
  (Array.isArray(v) && v.length === 0) ||
  (typeof v === 'object' && !Array.isArray(v) && Object.values(v as object).every(vacio))

/** Cualquier valor guardado (texto, número, Sí/No con detalle, listas de antecedentes) en una línea legible. */
function legible(v: unknown): string {
  if (vacio(v)) return '—'
  if (typeof v === 'boolean') return v ? 'Sí' : 'No'
  if (typeof v === 'string' || typeof v === 'number') return humanoSiEsClave(String(v))
  if (Array.isArray(v)) {
    const items = v.filter((x) => !vacio(x))
    // Lista simple (familiares): "madre, abuela materna"; lista de renglones (enfermedades): separadas con ";".
    return items.map(legible).join(items.every((x) => typeof x !== 'object') ? ', ' : '; ')
  }
  const o = v as Record<string, unknown>
  // Respuesta Sí/No con detalle: { presente, detalle, ... }
  if ('presente' in o) {
    if (o.presente === false) return 'No'
    if (o.presente !== true) return '—'
    const resto = Object.entries(o).filter(([k, x]) => k !== 'presente' && !vacio(x))
    return resto.length ? `Sí (${resto.map(([k, x]) => (k === 'detalle' ? legible(x) : `${humano(k)}: ${legible(x)}`)).join(', ')})` : 'Sí'
  }
  return Object.entries(o)
    .filter(([, x]) => !vacio(x))
    .map(([k, x]) => `${humano(k)}: ${legible(x)}`)
    .join('; ')
}
/** Los valores de catálogo ('abuela_materna', 'otros_paternos') se leen mejor sin guiones bajos. */
const humanoSiEsClave = (t: string) => (/^[a-z]+(_[a-z]+)+$/.test(t) ? t.replace(/_/g, ' ') : t)

export function CambiosHistoria({ pacienteId, actual }: { pacienteId: number; actual: HistoriaClinica }) {
  // `actual` cambia al guardar: se vuelve a pedir la lista para que aparezca el cambio recién hecho.
  const versiones = useAsync(() => backend.historiaClinica.versiones(pacienteId), [pacienteId, actual])

  return (
    <Card className="mt-4">
      <CardTitle className="mb-1 flex items-center gap-2">
        <History className="size-5" aria-hidden /> Cambios anteriores
      </CardTitle>
      <p className="mb-4 text-sm text-gris-500">
        Lo que decía la historia clínica antes de cada cambio (NOM-004: nada de lo registrado se pierde). El más reciente va primero.
      </p>
      {versiones.status === 'loading' && <SkeletonTarjeta lineas={3} />}
      {versiones.status === 'error' && (
        <Callout tipo="aviso" titulo="No se pudieron cargar los cambios anteriores." className="border-error bg-error-bg">
          <button type="button" className="cursor-pointer border-0 bg-transparent p-0 text-azul-600 underline" onClick={versiones.recargar}>
            Volver a intentar
          </button>
        </Callout>
      )}
      {versiones.status === 'ok' && versiones.data.length === 0 && (
        <p className="text-sm text-gris-700">Esta historia clínica no se ha modificado desde que se elaboró.</p>
      )}
      {versiones.status === 'ok' && versiones.data.length > 0 && (
        <ol className="m-0 flex list-none flex-col gap-3 p-0">
          {versiones.data.map((v, i) => (
            <Cambio key={v.id} version={v} despues={i === 0 ? (actual as unknown as Record<string, unknown>) : versiones.data[i - 1].datos} />
          ))}
        </ol>
      )}
    </Card>
  )
}

function Cambio({ version, despues }: { version: HistoriaVersion; despues: Record<string, unknown> }) {
  const campos = version.campos.map(etiqueta)
  return (
    <li className="rounded-md border border-gris-100">
      <details>
        <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-2 gap-y-1 p-3">
          <span className="font-mono text-sm">
            {formatFecha(version.fecha)} {formatHora(version.fecha)}
          </span>
          <span className="text-sm">
            <strong>{version.usuario_nombre}</strong> cambió {campos.length === 1 ? campos[0] : `${campos.length} campos`}
          </span>
          {campos.length > 1 && <span className="w-full text-xs text-gris-500">{campos.join(', ')}</span>}
        </summary>
        <dl className="m-0 flex flex-col gap-3 border-t border-gris-100 p-3">
          {version.campos.map((campo) => (
            <div key={campo}>
              <dt className="text-xs font-semibold uppercase tracking-wide text-gris-500">{etiqueta(campo)}</dt>
              <dd className="m-0 mt-1 grid gap-2 sm:grid-cols-2">
                <p className="m-0 rounded bg-gris-50 p-2 text-sm">
                  <span className="mr-1 font-semibold">Antes:</span>
                  {legible(version.datos[campo])}
                </p>
                <p className="m-0 rounded bg-azul-50 p-2 text-sm">
                  <span className="mr-1 font-semibold">Después:</span>
                  {campo in despues ? legible(despues[campo]) : 'Sin registro'}
                </p>
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </li>
  )
}
