import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Lock } from 'lucide-react'
import { expedienteApi, mensajeDeError } from '@/features/expediente/api'
import { Breadcrumb } from '@/features/expediente/componentes/Breadcrumb'
import { Cargando, ErrorCarga } from '@/features/expediente/componentes/Estados'
import { fotosApi } from '@/features/fotos/api'
import type { Angulo } from '@/features/fotos/tipos'
import { ANGULOS } from '@/features/fotos/tipos'
import { Camara } from '@/features/fotos/componentes/Camara'
import { motivoBloqueo } from '@/features/fotos/componentes/Autorizacion'
import { ApiError } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card, CardTitle } from '@/components/ui/card'
import { useAsync } from '@/lib/useAsync'
import { nombreCompleto } from '@/features/expediente/tipos'
import { cn, fechaLocal, formatFecha } from '@/lib/utils'
import { Select } from '@/components/ui/select'

type Tomada = { blob: Blob; url: string }

/** Captura de fotografías: 3 ángulos guiados desde la tablet (Evelyn Rendón). */
export function CapturaFotosPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const estado = useAsync(
    () => Promise.all([expedienteApi.paciente(id), fotosApi.autorizacion(id), fotosApi.consultas(id), fotosApi.sesiones(id)]),
    [id],
  )

  const [tomadas, setTomadas] = useState<Partial<Record<Angulo, Tomada>>>({})
  const [actual, setActual] = useState<Angulo>('frente')
  // undefined = el médico no ha elegido: se usa la sugerencia (la consulta de hoy sin fotos del antes).
  const [notaElegida, setNotaElegida] = useState<number | null | undefined>(undefined)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [bloqueadaPorServidor, setBloqueadaPorServidor] = useState(false)
  // Si una subida falla, se reintenta solo lo que faltó, en la misma sesión.
  const sesionRef = useRef<{ id: number; subidas: Set<Angulo> } | null>(null)

  // Libera las fotos en memoria al salir de la pantalla.
  const tomadasRef = useRef(tomadas)
  tomadasRef.current = tomadas
  useEffect(() => () => Object.values(tomadasRef.current).forEach((t) => t && URL.revokeObjectURL(t.url)), [])

  if (estado.status === 'loading') return <Cargando texto="Preparando la captura…" />
  if (estado.status === 'error') return <ErrorCarga error={estado.error} onReintentar={estado.recargar} />

  const [paciente, autorizacion, consultas, sesiones] = estado.data
  // Una consulta con procedimiento solo lleva una sesión "antes"; si ya la tiene, las fotos nuevas son de seguimiento.
  const conFotosAntes = new Set(sesiones.map((s) => s.nota_id).filter((n): n is number => n != null))
  const pendientesDeAntes = consultas
    .filter((c) => c.procedimientos.length > 0 && !conFotosAntes.has(c.id))
    .slice(0, 5)
  const hoyLocal = fechaLocal(new Date())
  const sugerida = pendientesDeAntes.find((c) => fechaLocal(new Date(c.fecha)) === hoyLocal)?.id ?? null
  const notaId = notaElegida === undefined ? sugerida : notaElegida
  const bloqueada = autorizacion.estado !== 'autorizada' || bloqueadaPorServidor
  const motivo = motivoBloqueo(bloqueadaPorServidor ? { estado: 'sin-firma' } : autorizacion)
  const listas = ANGULOS.filter((a) => tomadas[a.valor]).map((a) => a.valor)
  const completas = listas.length === ANGULOS.length
  const galeria = `/pacientes/${id}/fotos`

  function capturada(blob: Blob) {
    const anterior = tomadas[actual]
    if (anterior) URL.revokeObjectURL(anterior.url)
    const nuevas = { ...tomadas, [actual]: { blob, url: URL.createObjectURL(blob) } }
    setTomadas(nuevas)
    setError(null)
    const siguiente = ANGULOS.find((a) => !nuevas[a.valor])
    if (siguiente) setActual(siguiente.valor)
  }

  function repetir(angulo: Angulo) {
    const t = tomadas[angulo]
    if (t) URL.revokeObjectURL(t.url)
    setTomadas(({ [angulo]: _quitada, ...resto }) => resto)
    sesionRef.current?.subidas.delete(angulo)
    setActual(angulo)
  }

  async function guardar() {
    setGuardando(true)
    setError(null)
    try {
      if (!sesionRef.current) {
        const sesion = await fotosApi.crearSesion(id, { nota_id: notaId })
        sesionRef.current = { id: sesion.id, subidas: new Set() }
      }
      const s = sesionRef.current
      for (const { valor } of ANGULOS) {
        if (s.subidas.has(valor)) continue
        try {
          await fotosApi.subirFoto(s.id, valor, tomadas[valor]!.blob)
        } catch (e) {
          // 409: esa foto ya se había subido en un intento anterior.
          if (!(e instanceof ApiError && e.status === 409)) throw e
        }
        s.subidas.add(valor)
      }
      // replace: "Volver" desde la galería no regresa a una captura ya guardada.
      navigate(galeria, { state: { guardada: true }, replace: true })
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) setBloqueadaPorServidor(true)
      else setError(mensajeDeError(e, 'No se pudo guardar la sesión. Intenta de nuevo.'))
    } finally {
      setGuardando(false)
    }
  }

  const encabezado = (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[28px] font-bold">Captura de fotografías</h1>
        <p className="mt-1 text-sm text-gris-500">
          {nombreCompleto(paciente)} · <span className="font-mono">{paciente.folio}</span> ·{' '}
          {formatFecha(fechaLocal(new Date()))}
        </p>
      </div>
      <Button variant="outline" asChild>
        <Link to={galeria}>Cancelar</Link>
      </Button>
    </div>
  )

  return (
    <>
      <Breadcrumb
        items={[
          { label: 'Pacientes', to: '/pacientes' },
          { label: paciente.folio, to: `/pacientes/${id}` },
          { label: 'Captura de fotos' },
        ]}
      />
      {encabezado}

      {bloqueada || autorizacion.estado !== 'autorizada' ? (
        <>
          <Callout tipo="aviso" titulo={motivo.titulo} className="mt-6">
            {motivo.texto}
          </Callout>
          <Card className="mt-6 flex flex-col items-center gap-3 py-12 text-center">
            <div className="flex size-14 items-center justify-center rounded-full bg-gris-100">
              <Lock className="size-6 text-gris-700" aria-hidden />
            </div>
            <p className="font-display text-lg font-semibold">La cámara está bloqueada</p>
            <p className="max-w-sm text-sm text-gris-500">
              Para proteger al paciente, las fotos solo se toman después de que firma la autorización de uso clínico.
            </p>
            <Button asChild className="mt-2">
              <Link to={`/captura/${id}/autorizacion-fotos`}>Firmar autorización en tablet</Link>
            </Button>
          </Card>
        </>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-gris-500">
            <Badge variant="exito">Autorización de fotos firmada</Badge>
            <span>
              <span className="font-mono">{formatFecha(autorizacion.firmado_en)}</span> · solo uso clínico
            </span>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
            <Camara
              angulo={actual}
              folio={paciente.folio}
              tomadas={listas}
              miniaturas={Object.fromEntries(listas.map((a) => [a, tomadas[a]!.url]))}
              paciente={nombreCompleto(paciente)}
              onCambiarAngulo={setActual}
              onCaptura={capturada}
            />

            <div className="flex min-w-0 flex-col gap-4">
              <Card>
                <CardTitle className="mb-4">Ángulos de la sesión</CardTitle>
                <ol className="flex flex-col gap-4">
                  {ANGULOS.map((a, i) => {
                    const t = tomadas[a.valor]
                    const enCurso = !t && a.valor === actual
                    return (
                      <li key={a.valor} className="flex items-center gap-3">
                        <div
                          className={cn(
                            'h-15 w-12 shrink-0 overflow-hidden rounded-sm',
                            t ? 'bg-rosa-50' : 'border border-dashed border-gris-300 bg-gris-50',
                          )}
                        >
                          {t && <img src={t.url} alt={`${a.label}, tomada`} className="size-full object-cover" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold">
                            {i + 1}. {a.label}
                          </p>
                          {t ? (
                            <Badge variant="exito" className="mt-1 uppercase">Lista</Badge>
                          ) : enCurso ? (
                            <Badge variant="info" className="mt-1 uppercase">Tomando ahora</Badge>
                          ) : (
                            <Badge className="mt-1 uppercase">Pendiente</Badge>
                          )}
                        </div>
                        {t && (
                          <Button variant="ghost" size="sm" onClick={() => repetir(a.valor)} disabled={guardando}>
                            Repetir
                          </Button>
                        )}
                      </li>
                    )
                  })}
                </ol>
              </Card>

              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-semibold text-gris-700">¿Para qué son estas fotos?</span>
                <Select
                  value={notaId ?? ''}
                  onChange={(e) => setNotaElegida(e.target.value ? Number(e.target.value) : null)}
                  disabled={guardando || sesionRef.current !== null}
                  className="text-base"
                >
                  <option value="">Revaloración o seguimiento</option>
                  {pendientesDeAntes.map((c) => (
                      <option key={c.id} value={c.id}>
                        Antes de: {c.procedimientos.map((p) => `${p.producto} en ${p.zona.toLowerCase()}`).join(' y ')} ({formatFecha(c.fecha)})
                      </option>
                    ))}
                </Select>
                <span className="text-gris-500">
                  {notaId !== null && notaId === sugerida
                    ? 'Elegida la consulta de hoy, que aún no tiene fotos del antes.'
                    : 'La revaloración se agrupa sola con el procedimiento anterior.'}
                </span>
              </label>

              {error && (
                <Callout tipo="aviso" titulo="No se guardó la sesión">
                  {error}
                </Callout>
              )}

              <Button onClick={guardar} disabled={!completas || guardando} className="w-full">
                {guardando ? 'Guardando…' : 'Guardar sesión'}
              </Button>
              <p className="text-sm text-gris-500">
                Se activa cuando estén las 3 fotos. Se guardan con folio, fecha y hora.
              </p>
            </div>
          </div>
        </>
      )}
    </>
  )
}
