import { Link } from 'react-router'
import { Plus, TriangleAlert } from 'lucide-react'
import { edad, nombreCompleto, sinAlergias, type Paciente } from '@/features/expediente/tipos'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { formatFecha, iniciales } from '@/lib/utils'

const SEXO = { F: 'Femenino', M: 'Masculino', O: 'Otro' } as const

/** Encabezado del paciente con alergias siempre visibles (guía: Encabezado de expediente + Chip de alergias) */
export function PacienteHeader({ paciente, acciones = true }: { paciente: Paciente; acciones?: boolean }) {
  const nombre = nombreCompleto(paciente)
  const anios = edad(paciente.fecha_nacimiento)
  return (
    <Card className="flex flex-wrap items-start gap-5">
      <div
        className="flex size-14 shrink-0 items-center justify-center rounded-full bg-rosa-100 font-display text-lg font-bold text-rosa-700"
        aria-hidden
      >
        {iniciales(nombre)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold md:text-[28px]">{nombre}</h1>
          {paciente.activo ? <Badge variant="exito">Activo</Badge> : <Badge>Dado de baja</Badge>}
        </div>
        <p className="mt-1 font-mono text-sm text-gris-700">{paciente.folio}</p>
        <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-gris-700">
          {anios !== null && <span>{anios} años</span>}
          {paciente.sexo && <span>{SEXO[paciente.sexo]}</span>}
          {paciente.telefono && <span>Tel. {paciente.telefono}</span>}
          <span>
            Alta: <span className="font-mono">{formatFecha(paciente.fecha_registro)}</span>
          </span>
        </p>
        {/* Chip de alergias (Figma 162:759): siempre visible. Vacío = no se capturó, no "sin alergias". */}
        {sinAlergias(paciente.alergias) ? (
          <Badge variant="neutral" className="mt-3">
            Alergias: {paciente.alergias}
          </Badge>
        ) : paciente.alergias?.trim() ? (
          <Badge variant="error" className="mt-3">
            <TriangleAlert className="size-3.5" aria-hidden />
            Alergias: {paciente.alergias}
          </Badge>
        ) : (
          <Badge variant="aviso" className="mt-3">
            <TriangleAlert className="size-3.5" aria-hidden /> Alergias no registradas
          </Badge>
        )}
      </div>
      {acciones && (
        <div className="flex basis-full flex-wrap gap-3 lg:basis-auto lg:shrink-0">
          <Button variant="ghost" asChild>
            <Link to={`/pacientes/${paciente.id}/editar`}>Editar datos</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to={`/captura/${paciente.id}`}>Modo captura</Link>
          </Button>
          <Button asChild>
            <Link to={`/pacientes/${paciente.id}/consultas/nueva`}>
              <Plus aria-hidden /> Nueva consulta
            </Link>
          </Button>
        </div>
      )}
    </Card>
  )
}
