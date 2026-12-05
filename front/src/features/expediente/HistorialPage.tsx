import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { expedienteApi } from '@/features/expediente/api'
import { useAsync } from '@/lib/useAsync'
import { backend } from '@/lib/backend'
import { Breadcrumb } from '@/features/expediente/componentes/Breadcrumb'
import { ErrorCarga, EsqueletoExpediente, SkeletonLista } from '@/features/expediente/componentes/Estados'
import { PacienteHeader } from '@/features/expediente/componentes/PacienteHeader'
import { ExpedienteTabs } from '@/features/expediente/componentes/ExpedienteTabs'
import { ACCIONES, nombreTabla } from '@/features/bitacora/etiquetas'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { EventoBitacora } from '@/lib/esquemas'
import { diaEnZona, diaLargo, horaEnZona } from '@/lib/zona'

const LOTE = 200

/** "tipo_piel, gineco_obstetricos" -> "tipo piel, gineco obstetricos": qué campos cambiaron. */
function detalle(e: EventoBitacora): string | null {
  const d = e.detalle
  if (!d) return null
  if (Array.isArray(d.campos)) return `Campos: ${(d.campos as string[]).map((c) => c.replaceAll('_', ' ')).join(', ')}`
  if (d.pdf) return 'Descargó el PDF'
  if (d.modo_captura) return 'Desde la tablet (modo captura)'
  return null
}

const VARIANTE = { alta: 'exito', modificacion: 'aviso', consulta: 'neutral' } as const

/**
 * Pestaña "Actividad" (ruta /historial): lo que se ha hecho en el expediente, por día, según la bitácora
 * (`backend.bitacora.listar({ paciente_id })`). Las consultas (abrir una pantalla) se ocultan por defecto.
 */
export function HistorialPage() {
  const id = Number(useParams().id)
  const estado = useAsync(() => expedienteApi.paciente(id), [id])
  const [limite, setLimite] = useState(LOTE)
  const [conConsultas, setConConsultas] = useState(false)
  // Sin la casilla, se piden solo altas y modificaciones: si no, las aperturas del expediente llenarían el lote.
  const eventos = useAsync(async () => {
    const pedir = (accion?: 'alta' | 'modificacion') => backend.bitacora.listar({ paciente_id: id, accion, limit: limite + 1 })
    if (conConsultas) return pedir()
    const [altas, cambios] = await Promise.all([pedir('alta'), pedir('modificacion')])
    return [...altas, ...cambios].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id)
  }, [id, limite, conConsultas])

  if (estado.status === 'loading')
    return (
      <EsqueletoExpediente pacienteId={id} seccion="Actividad" texto="Cargando actividad…">
        <SkeletonLista filas={6} />
      </EsqueletoExpediente>
    )
  if (estado.status === 'error') return <ErrorCarga error={estado.error} onReintentar={estado.recargar} />

  const paciente = estado.data
  return (
    <>
      <Breadcrumb
        items={[
          { label: 'Pacientes', to: '/pacientes' },
          { label: paciente.folio, to: `/pacientes/${id}` },
          { label: 'Actividad' },
        ]}
      />
      <PacienteHeader paciente={paciente} />
      <ExpedienteTabs pacienteId={id} />
      <div className="mt-6">
        <Actividad
          estado={eventos}
          conConsultas={conConsultas}
          onConConsultas={setConConsultas}
          limite={limite}
          onMas={() => setLimite((l) => l + LOTE)}
        />
      </div>
    </>
  )
}

function Actividad({
  estado,
  conConsultas,
  onConConsultas,
  limite,
  onMas,
}: {
  estado: ReturnType<typeof useAsync<EventoBitacora[]>>
  conConsultas: boolean
  onConConsultas: (v: boolean) => void
  limite: number
  onMas: () => void
}) {
  const lista = estado.status === 'ok' ? estado.data : estado.status === 'loading' ? estado.anterior : undefined
  const visibles = (lista ?? []).slice(0, limite)
  const usuarios = useUsuarios(visibles)
  if (estado.status === 'error') return <ErrorCarga error={estado.error} onReintentar={estado.recargar} />
  if (!lista) return <SkeletonLista filas={6} />
  const hayMas = lista.length > limite
  const dias = [...new Set(visibles.map((e) => diaEnZona(e.fecha)))]
  return (
    <div className="flex flex-col gap-4">
      <label className="flex min-h-11 items-center gap-3 self-start text-sm">
        <input type="checkbox" className="size-5 accent-azul-600" checked={conConsultas} onChange={(e) => onConConsultas(e.target.checked)} />
        Mostrar también cuándo se consultó el expediente
      </label>
      {visibles.length === 0 ? (
        <Card className="p-6 text-center text-sm text-gris-500">Todavía no hay cambios en este expediente.</Card>
      ) : (
        dias.map((dia) => (
          <Card key={dia} className="p-5">
            <h2 className="mb-2 font-display text-base font-semibold first-letter:uppercase">{diaLargo(dia, true)}</h2>
            <ul className="divide-y divide-gris-100">
              {visibles
                .filter((e) => diaEnZona(e.fecha) === dia)
                .map((e) => (
                  <li key={e.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-3 text-sm">
                    <span className="w-12 shrink-0 font-mono text-gris-500">{horaEnZona(e.fecha)}</span>
                    <Badge variant={VARIANTE[e.accion]}>{ACCIONES[e.accion]}</Badge>
                    <span className="font-semibold">
                      {nombreTabla(e.tabla)}
                      {e.registro_id !== null && e.tabla !== 'pacientes' ? ` #${e.registro_id}` : ''}
                    </span>
                    <span className="text-gris-700">por {usuarios.get(e.usuario_id) ?? `usuario #${e.usuario_id}`}</span>
                    {detalle(e) && <span className="basis-full pl-[60px] text-xs text-gris-500">{detalle(e)}</span>}
                  </li>
                ))}
            </ul>
          </Card>
        ))
      )}
      {hayMas && (
        <Button variant="outline" className="self-center" onClick={onMas} disabled={estado.status === 'loading'}>
          Ver más
        </Button>
      )}
    </div>
  )
}

/** Nombres de quienes aparecen en la actividad (una petición por persona). */
function useUsuarios(eventos: EventoBitacora[]) {
  const [nombres, setNombres] = useState<ReadonlyMap<number, string>>(new Map())
  const clave = [...new Set(eventos.map((e) => e.usuario_id))].sort().join(',')
  useEffect(() => {
    const faltan = clave ? clave.split(',').map(Number).filter((id) => !nombres.has(id)) : []
    if (!faltan.length) return
    let vigente = true
    Promise.all(faltan.map((id) => backend.usuarios.ver(id).then((u) => [id, u.nombre] as const).catch(() => null))).then((pares) => {
      if (!vigente) return
      setNombres((ant) => new Map([...ant, ...pares.filter((p) => p !== null)]))
    })
    return () => {
      vigente = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando cambian las personas
  }, [clave])
  return nombres
}
