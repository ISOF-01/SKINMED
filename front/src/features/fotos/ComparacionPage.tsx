import { Link, useParams, useSearchParams } from 'react-router'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/label'
import { Callout } from '@/components/ui/callout'
import { useAsync } from '@/lib/useAsync'
import { fotosApi } from './api'
import { FotoImagen } from './componentes/FotoImagen'
import { ANGULOS, ANGULO_LABEL } from './tipos'

const fecha = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' })
const control = 'min-h-11 w-full rounded-md border border-gris-300 bg-blanco px-2 text-sm'

export function ComparacionPage() {
  const pacienteId = Number(useParams().id)
  const [params, setParams] = useSearchParams()
  const resultado = useAsync(() => fotosApi.sesiones(pacienteId), [pacienteId])
  const angulo = ANGULOS.find(({ valor }) => valor === params.get('angulo'))?.valor ?? 'frente'
  const sesiones = resultado.status === 'ok' ? [...resultado.data].sort((a, b) =>
    Date.parse(a.fecha) - Date.parse(b.fecha)) : []
  const antes = sesiones.find(s => s.id === Number(params.get('antes'))) ?? sesiones[0]
  const despues = sesiones.find(s => s.id === Number(params.get('despues'))) ?? sesiones[sesiones.length - 1]
  function cambiar(campo: string, valor: string) {
    setParams(actual => {
      const siguiente = new URLSearchParams(actual)
      siguiente.set(campo, valor)
      return siguiente
    }, { replace: true })
  }

  return <div className="space-y-5">
    <Link className="text-sm text-azul-600 underline" to={`/pacientes/${pacienteId}/fotos`}>Volver a fotografías</Link>
    <h1 className="text-3xl font-bold">Comparación antes y después</h1>
    {resultado.status === 'loading' && <p role="status">Cargando fotografías…</p>}
    {resultado.status === 'error' && <Callout tipo="aviso" titulo="No se pudieron cargar las fotografías"
      accion={<button className="underline" onClick={resultado.recargar}>Reintentar</button>} />}
    {resultado.status === 'ok' && (sesiones.length < 2
      ? <Callout tipo="info" titulo="Se necesitan dos sesiones para comparar fotografías." />
      : <Card className="space-y-5 p-3 sm:p-6">
        <Field label="Ángulo de ambas fotografías">
          <select className={control} value={angulo} onChange={e => cambiar('angulo', e.target.value)}>
            {ANGULOS.map(a => <option key={a.valor} value={a.valor}>{a.label}</option>)}
          </select>
        </Field>
        {antes.id === despues.id && <Callout tipo="info" titulo="Elige dos sesiones distintas para comparar." />}
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          {([{ campo: 'antes', titulo: 'Antes', sesion: antes }, { campo: 'despues', titulo: 'Después', sesion: despues }]).map(({ campo, titulo, sesion }) => {
            const foto = sesion.fotografias.find(f => f.angulo === angulo)
            return <div key={campo} className="min-w-0 space-y-3">
              <Field label={titulo}>
                <select className={control} value={sesion.id} onChange={e => cambiar(campo, e.target.value)}>
                  {sesiones.map(s => <option key={s.id} value={s.id}>{fecha.format(new Date(s.fecha))}</option>)}
                </select>
              </Field>
              <div className="grid aspect-square place-items-center overflow-hidden rounded-md bg-gris-50">
                {foto ? <FotoImagen key={foto.id} foto={foto} alt={`${titulo} · ${ANGULO_LABEL[angulo]}`} className="object-contain" />
                  : <p className="p-2 text-center text-sm">No hay foto de este ángulo.</p>}
              </div>
            </div>
          })}
        </div>
      </Card>)}
  </div>
}
