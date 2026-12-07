import { Link, useParams, useSearchParams } from 'react-router'
import { Camera, Columns2, ImageOff, Images } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Breadcrumb } from '@/features/expediente/componentes/Breadcrumb'
import { ErrorCarga, EsqueletoExpediente } from '@/features/expediente/componentes/Estados'
import { ExpedienteTabs } from '@/features/expediente/componentes/ExpedienteTabs'
import { PacienteHeader } from '@/features/expediente/componentes/PacienteHeader'
import { expedienteApi } from '@/features/expediente/api'
import { Skeleton } from '@/components/ui/skeleton'
import { useAsync } from '@/lib/useAsync'
import { cn } from '@/lib/utils'
import { fotosApi } from './api'
import { FotoImagen } from './componentes/FotoImagen'
import { ANGULOS, ANGULO_LABEL, type SesionFoto } from './tipos'

const fecha = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' })
const soloFecha = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long' })

/** Antes y después lado a lado: el mismo ángulo de dos sesiones distintas. */
export function ComparacionPage() {
  const pacienteId = Number(useParams().id)
  const [params, setParams] = useSearchParams()
  const resultado = useAsync(
    () => Promise.all([expedienteApi.paciente(pacienteId), fotosApi.sesiones(pacienteId)]),
    [pacienteId],
  )

  if (resultado.status === 'loading')
    return (
      <EsqueletoExpediente pacienteId={pacienteId} seccion="Comparar" texto="Cargando fotografías…">
        <div className="mt-6 space-y-5">
          <Skeleton className="h-7 w-72" />
          <Card className="space-y-5">
            <Skeleton className="h-11 w-full" />
            <div className="grid grid-cols-2 gap-4">
              {[0, 1].map((i) => (
                <div key={i} className="space-y-3">
                  <Skeleton className="h-11 w-full" />
                  <Skeleton className="aspect-square w-full" />
                </div>
              ))}
            </div>
          </Card>
        </div>
      </EsqueletoExpediente>
    )
  if (resultado.status === 'error') return <ErrorCarga error={resultado.error} onReintentar={resultado.recargar} />

  const [paciente, todas] = resultado.data
  const sesiones = [...todas].sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha))
  const angulo = ANGULOS.find(({ valor }) => valor === params.get('angulo'))?.valor ?? 'frente'
  const antes = sesiones.find((s) => s.id === Number(params.get('antes'))) ?? sesiones[0]
  const despues = sesiones.find((s) => s.id === Number(params.get('despues'))) ?? sesiones[sesiones.length - 1]
  const galeria = `/pacientes/${pacienteId}/fotos`

  function cambiar(campo: string, valor: string) {
    setParams(
      (actual) => {
        const siguiente = new URLSearchParams(actual)
        siguiente.set(campo, valor)
        return siguiente
      },
      // Cambiar de ángulo o de sesión no sube la pantalla: se están viendo las fotos.
      { replace: true, preventScrollReset: true },
    )
  }

  return (
    <>
      <Breadcrumb
        items={[
          { label: 'Pacientes', to: '/pacientes' },
          { label: paciente.folio, to: `/pacientes/${pacienteId}` },
          { label: 'Fotos', to: galeria },
          { label: 'Comparar' },
        ]}
      />
      <PacienteHeader paciente={paciente} />
      <ExpedienteTabs pacienteId={pacienteId} />

      <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold">Comparación antes y después</h2>
          <p className="text-sm text-gris-500">El mismo ángulo de dos sesiones, lado a lado · solo uso clínico</p>
        </div>
        {sesiones.length >= 2 && (
          <Button asChild variant="outline">
            <Link to={galeria}>
              <Images aria-hidden /> Ver todas las fotos
            </Link>
          </Button>
        )}
      </div>

      {sesiones.length < 2 ? (
        <SinSesiones pacienteId={pacienteId} primera={sesiones[0]} />
      ) : (
        <Card className="mt-4 space-y-5">
          <Field label="Ángulo de ambas fotografías" className="max-w-sm">
            <Select value={angulo} onChange={(e) => cambiar('angulo', e.target.value)}>
              {ANGULOS.map((a) => (
                <option key={a.valor} value={a.valor}>
                  {a.label}
                </option>
              ))}
            </Select>
          </Field>
          {antes.id === despues.id && (
            <p role="status" className="rounded-md bg-azul-50 px-4 py-3 text-sm text-azul-700">
              Elige dos sesiones distintas para comparar.
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
            {[
              { campo: 'antes', titulo: 'Antes', sesion: antes },
              { campo: 'despues', titulo: 'Después', sesion: despues },
            ].map(({ campo, titulo, sesion }) => {
              const foto = sesion.fotografias.find((f) => f.angulo === angulo)
              return (
                <div key={campo} className="min-w-0 space-y-3">
                  <Field label={titulo}>
                    <Select value={sesion.id} onChange={(e) => cambiar(campo, e.target.value)}>
                      {sesiones.map((s) => (
                        <option key={s.id} value={s.id}>
                          {/* Con consulta = fotos del antes; sin consulta = revaloración o seguimiento. */}
                          {s.nota_id ? 'Antes' : 'Revaloración'} · {fecha.format(new Date(s.fecha))}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <div className="grid aspect-square place-items-center overflow-hidden rounded-md bg-gris-50">
                    {foto ? (
                      <FotoImagen
                        key={foto.id}
                        foto={foto}
                        alt={`${titulo} · ${ANGULO_LABEL[angulo]}`}
                        className="object-contain"
                      />
                    ) : (
                      <p className="flex flex-col items-center gap-2 p-2 text-center text-sm text-gris-500">
                        <ImageOff className="size-6" aria-hidden />
                        No hay foto de este ángulo.
                      </p>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      )}
    </>
  )
}

/**
 * Faltan sesiones para comparar: muestra los dos recuadros (antes y después) con lo que ya hay
 * y lo que falta, y lleva a tomar las fotos.
 */
function SinSesiones({ pacienteId, primera }: { pacienteId: number; primera?: SesionFoto }) {
  const frente = primera?.fotografias.find((f) => f.angulo === 'frente')
  return (
    <Card className="mt-4 flex flex-col items-center gap-6 px-6 py-10 text-center">
      <div className="grid w-full max-w-xl grid-cols-2 gap-4">
        <Recuadro
          titulo="Antes"
          detalle={primera ? soloFecha.format(new Date(primera.fecha)) : 'Antes del procedimiento'}
          lista={Boolean(primera)}
        >
          {frente && <FotoImagen foto={frente} alt="Antes · Frente" className="object-cover" />}
        </Recuadro>
        <Recuadro titulo="Después" detalle="En la revaloración (15 días)" lista={false} />
      </div>
      <div className="flex flex-col items-center gap-2">
        <div className="flex size-12 items-center justify-center rounded-full bg-azul-50">
          <Columns2 className="size-6 text-azul-600" aria-hidden />
        </div>
        <p className="font-display text-lg font-semibold">
          {primera ? 'Falta la sesión de revaloración' : 'Aún no hay fotos para comparar'}
        </p>
        <p className="max-w-md text-sm text-gris-500">
          {primera
            ? 'Ya están las fotos de antes. Cuando el paciente regrese a su revaloración, toma otra sesión con los mismos ángulos y aquí se verán lado a lado.'
            : 'Se necesitan dos sesiones: las fotos de antes del procedimiento y las de la revaloración, con los mismos tres ángulos.'}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild>
          <Link to={`/pacientes/${pacienteId}/fotos/captura`}>
            <Camera aria-hidden /> Tomar fotos
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link to={`/pacientes/${pacienteId}/fotos`}>
            <Images aria-hidden /> Ver fotografías
          </Link>
        </Button>
      </div>
    </Card>
  )
}

function Recuadro({
  titulo,
  detalle,
  lista,
  children,
}: {
  titulo: string
  detalle: string
  lista: boolean
  children?: React.ReactNode
}) {
  return (
    <div className="min-w-0 space-y-2 text-left">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-gris-700">{titulo}</p>
        <p className="truncate text-xs text-gris-500">{detalle}</p>
      </div>
      <div
        className={cn(
          'grid aspect-square place-items-center overflow-hidden rounded-md',
          lista ? 'bg-gris-50' : 'border-2 border-dashed border-gris-300 bg-blanco',
        )}
      >
        {children ?? (
          <span className="flex flex-col items-center gap-1 text-xs text-gris-500">
            <Camera className="size-6" aria-hidden />
            {lista ? 'Sesión guardada' : 'Pendiente'}
          </span>
        )}
      </div>
    </div>
  )
}
