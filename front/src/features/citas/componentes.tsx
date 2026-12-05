import { Badge } from '@/components/ui/badge'
import type { Cita } from '@/lib/esquemas'

export const TIPO_CITA: Record<Cita['tipo'], string> = { consulta: 'Consulta', revaloracion: 'Revaloración' }
export const ESTADO_CITA: Record<Cita['estado'], string> = { programada: 'Programada', atendida: 'Atendida', cancelada: 'Cancelada' }

export function BadgeTipo({ tipo }: { tipo: Cita['tipo'] }) {
  return <Badge variant={tipo === 'revaloracion' ? 'info' : 'neutral'}>{TIPO_CITA[tipo]}</Badge>
}

export function BadgeEstado({ estado }: { estado: Cita['estado'] }) {
  const variante = estado === 'atendida' ? 'exito' : estado === 'cancelada' ? 'neutral' : 'aviso'
  return (
    <Badge variant={variante} className={estado === 'cancelada' ? 'line-through' : undefined}>
      {ESTADO_CITA[estado]}
    </Badge>
  )
}
