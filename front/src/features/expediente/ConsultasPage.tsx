import { useEffect } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { PenLine } from 'lucide-react'
import { expedienteApi } from '@/features/expediente/api'
import { useAsync } from '@/lib/useAsync'
import { Breadcrumb } from '@/features/expediente/componentes/Breadcrumb'
import { ErrorCarga, EsqueletoExpediente, SkeletonTarjeta } from '@/features/expediente/componentes/Estados'
import { PacienteHeader } from '@/features/expediente/componentes/PacienteHeader'
import { ExpedienteTabs } from '@/features/expediente/componentes/ExpedienteTabs'
import { NotaCard } from '@/features/expediente/componentes/NotaCard'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'

/**
 * Pestaña "Consultas": todas las notas de evolución, de la más reciente a la más antigua, con sus procedimientos.
 * Las notas no se editan (NOM-004): "Registrar corrección" abre Nueva consulta con `corrige_nota_id`.
 */
export function ConsultasPage() {
  const id = Number(useParams().id)
  const estado = useAsync(() => Promise.all([expedienteApi.paciente(id), expedienteApi.consultas(id)]), [id])
  const { hash } = useLocation()

  // Enlaces "Corrige la nota #N" / "Corregida por": al cargar las notas, lleva a la nota indicada en `#nota-N`.
  useEffect(() => {
    if (estado.status === 'ok' && hash)
      document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' })
  }, [estado.status, hash])

  if (estado.status === 'loading')
    return (
      <EsqueletoExpediente pacienteId={id} seccion="Consultas" texto="Cargando consultas…">
        <div className="flex flex-col gap-4">
          <SkeletonTarjeta lineas={4} />
          <SkeletonTarjeta lineas={4} />
        </div>
      </EsqueletoExpediente>
    )
  if (estado.status === 'error') return <ErrorCarga error={estado.error} onReintentar={estado.recargar} />

  const [paciente, notas] = estado.data
  const ordenadas = [...notas].sort((a, b) => b.fecha.localeCompare(a.fecha))
  // Nota original → notas que la corrigen.
  const correcciones = new Map<number, number[]>()
  for (const n of ordenadas)
    if (n.corrige_nota_id)
      correcciones.set(n.corrige_nota_id, [...(correcciones.get(n.corrige_nota_id) ?? []), n.id])

  return (
    <>
      <Breadcrumb
        items={[
          { label: 'Pacientes', to: '/pacientes' },
          { label: paciente.folio, to: `/pacientes/${id}` },
          { label: 'Consultas' },
        ]}
      />
      <PacienteHeader paciente={paciente} />
      <ExpedienteTabs pacienteId={id} />

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Consultas</CardTitle>
          <span className="text-sm text-gris-500">{ordenadas.length} en total</span>
        </CardHeader>
        <p className="mb-4 text-sm text-gris-700">
          Las notas no se editan ni se borran. Si una tiene un error, registra una corrección: queda como nota
          nueva ligada a la original.
        </p>
        {ordenadas.length === 0 ? (
          <p className="text-sm text-gris-500">Sin consultas registradas.</p>
        ) : (
          <div className="flex flex-col gap-4">
            {ordenadas.map((n) => (
              <NotaCard
                key={n.id}
                consulta={n}
                conProcedimientos
                corregidaPor={correcciones.get(n.id)}
                acciones={
                  paciente.activo && (
                    <Button variant="outline" size="sm" asChild>
                      <Link to={`/pacientes/${id}/consultas/nueva?corrige=${n.id}`}>
                        <PenLine aria-hidden /> Registrar corrección
                      </Link>
                    </Button>
                  )
                }
              />
            ))}
          </div>
        )}
      </Card>
    </>
  )
}
