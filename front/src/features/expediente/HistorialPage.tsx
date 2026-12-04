import { useParams } from 'react-router'
import { expedienteApi } from '@/features/expediente/api'
import { useAsync } from '@/lib/useAsync'
import { Breadcrumb } from '@/features/expediente/componentes/Breadcrumb'
import { Cargando, ErrorCarga } from '@/features/expediente/componentes/Estados'
import { PacienteHeader } from '@/features/expediente/componentes/PacienteHeader'
import { ExpedienteTabs } from '@/features/expediente/componentes/ExpedienteTabs'
import { EnConstruccion } from '@/components/EnConstruccion'

/**
 * Pestaña "Historial": la bitácora filtrada por este paciente (`backend.bitacora.listar({ paciente_id })`).
 * Reutiliza la pantalla de Bitácora de Mirtha (PR #23); se conecta en cuanto esa pantalla esté en develop.
 */
export function HistorialPage() {
  const id = Number(useParams().id)
  const estado = useAsync(() => expedienteApi.paciente(id), [id])

  if (estado.status === 'loading') return <Cargando />
  if (estado.status === 'error') return <ErrorCarga error={estado.error} onReintentar={estado.recargar} />

  const paciente = estado.data
  return (
    <>
      <Breadcrumb
        items={[
          { label: 'Pacientes', to: '/pacientes' },
          { label: paciente.folio, to: `/pacientes/${id}` },
          { label: 'Historial' },
        ]}
      />
      <PacienteHeader paciente={paciente} />
      <ExpedienteTabs pacienteId={id} />
      <div className="mt-6">
        <EnConstruccion
          titulo="Historial del paciente"
          responsable="usa la Bitácora de Mirtha Castro (PR #23)"
        />
      </div>
    </>
  )
}
