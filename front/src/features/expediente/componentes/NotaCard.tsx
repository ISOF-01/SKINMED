import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Lock } from 'lucide-react'
import type { Nota } from '@/features/expediente/tipos'
import { Badge } from '@/components/ui/badge'
import { formatFecha, formatHora } from '@/lib/utils'

const UNIDAD: Record<string, string> = { U: 'U', ml: 'ml', sesion: 'sesión' }

/**
 * Tarjeta de nota de solo lectura (las notas son inmutables, NOM-004).
 * `conProcedimientos` lista lo aplicado en la consulta; `corregidaPor` son las notas que la corrigen;
 * `acciones` va al pie (p. ej. "Registrar corrección").
 */
export function NotaCard({
  consulta,
  compacta = false,
  conProcedimientos = false,
  corregidaPor = [],
  acciones,
}: {
  consulta: Nota
  compacta?: boolean
  conProcedimientos?: boolean
  corregidaPor?: number[]
  acciones?: ReactNode
}) {
  const signos = [
    consulta.presion_arterial && `TA ${consulta.presion_arterial} mmHg`,
    consulta.frecuencia_cardiaca && `FC ${consulta.frecuencia_cardiaca} lpm`,
    consulta.temperatura_c && `${consulta.temperatura_c} °C`,
    consulta.peso_kg && `${consulta.peso_kg} kg`,
  ].filter(Boolean)
  // Las notas ligadas se abren en la pestaña Consultas (ConsultasPage hace scroll a `#nota-N`).
  const enlaceNota = (n: number) => `/pacientes/${consulta.paciente_id}/consultas#nota-${n}`
  return (
    <article id={`nota-${consulta.id}`} className="scroll-mt-6 rounded-md border border-gris-100 p-4">
      <header className="flex flex-wrap items-start justify-between gap-2 border-b border-gris-100 pb-3">
        <div>
          <h3 className="font-display font-semibold">{consulta.diagnostico || 'Nota de evolución'}</h3>
          <p className="font-mono text-sm text-gris-700">
            {formatFecha(consulta.fecha)} · {formatHora(consulta.fecha)}
            {!compacta && <> · Nota #{consulta.id}</>}
          </p>
        </div>
        <Badge>
          <Lock className="size-3" aria-hidden /> Solo lectura
        </Badge>
      </header>
      {consulta.corrige_nota_id && (
        <p className="mt-3 text-xs font-semibold text-aviso">
          Corrige la nota{' '}
          <Link to={enlaceNota(consulta.corrige_nota_id)} className="underline">
            #{consulta.corrige_nota_id}
          </Link>
        </p>
      )}
      {corregidaPor.length > 0 && (
        <p className="mt-3 text-xs font-semibold text-aviso">
          Corregida por{' '}
          {corregidaPor.map((n, i) => (
            <span key={n}>
              {i > 0 && ', '}
              <Link to={enlaceNota(n)} className="underline">
                nota #{n}
              </Link>
            </span>
          ))}
        </p>
      )}
      {consulta.motivo && (
        <p className="mt-3 text-sm">
          <span className="font-semibold">Motivo:</span> {consulta.motivo}
        </p>
      )}
      <p
        className={
          compacta
            ? 'mt-3 line-clamp-4 text-sm leading-relaxed'
            : 'mt-3 whitespace-pre-line text-sm leading-relaxed'
        }
      >
        {consulta.evolucion}
      </p>
      {!compacta && consulta.plan && (
        <p className="mt-2 text-sm">
          <span className="font-semibold">Plan:</span> {consulta.plan}
        </p>
      )}
      {signos.length > 0 && <p className="mt-2 font-mono text-xs text-gris-700">{signos.join(' · ')}</p>}
      {conProcedimientos && consulta.procedimientos.length > 0 && (
        <ul className="mt-3 divide-y divide-gris-100 rounded-md border border-gris-100 text-sm">
          {consulta.procedimientos.map((p) => (
            <li
              key={p.id}
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3 py-2"
            >
              <span>
                <span className="font-semibold">{p.producto}</span> · {p.zona}
                {p.observaciones && <span className="text-gris-700"> · {p.observaciones}</span>}
              </span>
              <span className="whitespace-nowrap font-mono">
                {p.cantidad} {UNIDAD[p.unidad] ?? p.unidad}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gris-700">
          {consulta.medico.nombre}
          {consulta.medico.cedula_profesional && (
            <>
              {' '}
              · Céd. <span className="font-mono">{consulta.medico.cedula_profesional}</span>
            </>
          )}
        </p>
        {acciones}
      </div>
    </article>
  )
}
