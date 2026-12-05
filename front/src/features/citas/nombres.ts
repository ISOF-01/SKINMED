import { useMemo } from 'react'
import { pacientesApi } from '@/features/pacientes/api'
import type { PacienteListItem } from '@/lib/esquemas'
import { useAsync } from '@/lib/useAsync'

/**
 * Nombres de los pacientes para las citas (la cita solo trae paciente_id).
 * Se carga la lista una vez (activos y dados de baja) en lugar de un GET por cita.
 */
export function usePacientes() {
  const lista = useAsync(() => pacientesApi.listar(), [])
  const porId = useMemo(() => {
    const mapa = new Map<number, PacienteListItem>()
    if (lista.status === 'ok') for (const p of lista.data) mapa.set(p.id, p)
    return mapa
  }, [lista])
  const nombre = (id: number) => {
    const p = porId.get(id)
    return p ? `${p.nombre} ${p.apellidos}`.trim() : `Paciente #${id}`
  }
  return { lista, porId, nombre }
}
