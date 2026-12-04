import { Lock } from 'lucide-react'
import type { Nota } from '@/features/expediente/tipos'
import { Badge } from '@/components/ui/badge'
import { formatFecha, formatHora } from '@/lib/utils'

/** Tarjeta de nota de solo lectura (las notas son inmutables, NOM-004) */
export function NotaCard({ consulta, compacta = false }: { consulta: Nota; compacta?: boolean }) {
  const signos = [
    consulta.presion_arterial && `TA ${consulta.presion_arterial} mmHg`,
    consulta.frecuencia_cardiaca && `FC ${consulta.frecuencia_cardiaca} lpm`,
    consulta.temperatura_c && `${consulta.temperatura_c} °C`,
    consulta.peso_kg && `${consulta.peso_kg} kg`,
  ].filter(Boolean)
  return (
    <article className="rounded-md border border-gris-100 p-4">
      <header className="flex flex-wrap items-start justify-between gap-2 border-b border-gris-100 pb-3">
        <div>
          <h3 className="font-display font-semibold">{consulta.diagnostico || 'Nota de evolución'}</h3>
          <p className="font-mono text-sm text-gris-700">
            {formatFecha(consulta.fecha)} · {formatHora(consulta.fecha)}
          </p>
        </div>
        <Badge>
          <Lock className="size-3" aria-hidden /> Solo lectura
        </Badge>
      </header>
      <p className={compacta ? 'mt-3 line-clamp-4 text-sm leading-relaxed' : 'mt-3 text-sm leading-relaxed'}>
        {consulta.evolucion}
      </p>
      {!compacta && consulta.plan && <p className="mt-2 text-sm"><span className="font-semibold">Plan:</span> {consulta.plan}</p>}
      {signos.length > 0 && <p className="mt-2 font-mono text-xs text-gris-700">{signos.join(' · ')}</p>}
      {consulta.corrige_nota_id && (
        <p className="mt-2 text-xs text-aviso">Corrige la nota #{consulta.corrige_nota_id}</p>
      )}
      <p className="mt-3 text-sm text-gris-700">
        {consulta.medico.nombre}
        {consulta.medico.cedula_profesional && (
          <> · Céd. <span className="font-mono">{consulta.medico.cedula_profesional}</span></>
        )}
      </p>
    </article>
  )
}
