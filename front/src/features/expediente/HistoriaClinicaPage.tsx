import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { expedienteApi, mensajeDeError } from '@/features/expediente/api'
import { useAsync } from '@/lib/useAsync'
import { Breadcrumb } from '@/features/expediente/componentes/Breadcrumb'
import { Cargando, ErrorCarga } from '@/features/expediente/componentes/Estados'
import { PacienteHeader } from '@/features/expediente/componentes/PacienteHeader'
import { ExpedienteTabs } from '@/features/expediente/componentes/ExpedienteTabs'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { formatFecha, parseDecimal } from '@/lib/utils'
import { errorDeRango } from '@/features/expediente/rangos'
import type { HistoriaClinica, HistoriaIn } from '@/features/expediente/tipos'

/**
 * Historia clínica (GET/POST/PATCH /pacientes/{id}/historia-clinica). Los campos son los de HistoriaIn del
 * backend. Los antecedentes son texto libre mientras el backend no tenga la estructura del formato en papel
 * (ver el issue de backend).
 */
type CampoTexto =
  | 'antecedentes_heredofamiliares'
  | 'antecedentes_patologicos'
  | 'antecedentes_no_patologicos'
  | 'antecedentes_gineco_obstetricos'
  | 'padecimiento_actual'
  | 'presion_arterial'
  | 'exploracion_fisica'
  | 'diagnostico'
  | 'plan_tratamiento'
  | 'pronostico'
type CampoNum = 'frecuencia_cardiaca' | 'frecuencia_respiratoria' | 'temperatura_c' | 'peso_kg' | 'talla_cm'

const ANTECEDENTES: { clave: CampoTexto; label: string; ayuda?: string }[] = [
  { clave: 'antecedentes_heredofamiliares', label: 'Heredofamiliares', ayuda: 'Diabetes, hipertensión, cáncer… y en quién.' },
  { clave: 'antecedentes_patologicos', label: 'Personales patológicos', ayuda: 'Enfermedades, cirugías, alergias, medicamentos.' },
  { clave: 'antecedentes_no_patologicos', label: 'Personales no patológicos', ayuda: 'Tabaquismo, alcohol, actividad física, exposición solar.' },
  { clave: 'antecedentes_gineco_obstetricos', label: 'Gineco-obstétricos', ayuda: 'Embarazo y lactancia contraindican toxina y rellenos.' },
]
const CAMPOS_NUM: { clave: CampoNum; label: string; unidad: string; entero?: boolean }[] = [
  { clave: 'frecuencia_cardiaca', label: 'Frec. cardiaca', unidad: 'lpm', entero: true },
  { clave: 'frecuencia_respiratoria', label: 'Frec. respiratoria', unidad: 'rpm', entero: true },
  { clave: 'temperatura_c', label: 'Temperatura', unidad: '°C' },
  { clave: 'peso_kg', label: 'Peso', unidad: 'kg' },
  { clave: 'talla_cm', label: 'Talla', unidad: 'cm', entero: true },
]
const TEXTOS: CampoTexto[] = [
  ...ANTECEDENTES.map((a) => a.clave),
  'padecimiento_actual',
  'presion_arterial',
  'exploracion_fisica',
  'diagnostico',
  'plan_tratamiento',
  'pronostico',
]

type Formulario = Record<CampoTexto | CampoNum, string>

function aFormulario(h: HistoriaClinica | null): Formulario {
  const f = {} as Formulario
  for (const c of TEXTOS) f[c] = h?.[c] ?? ''
  for (const c of CAMPOS_NUM) f[c.clave] = h?.[c.clave] == null ? '' : String(h[c.clave])
  return f
}

function aHistoriaIn(f: Formulario): HistoriaIn {
  const body: HistoriaIn = {}
  for (const c of TEXTOS) if (c !== 'pronostico') body[c] = f[c].trim() || null
  body.pronostico = (f.pronostico || null) as HistoriaIn['pronostico']
  for (const c of CAMPOS_NUM) body[c.clave] = parseDecimal(f[c.clave])
  return body
}

export function HistoriaClinicaPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const datos = useAsync(() => Promise.all([expedienteApi.paciente(id), expedienteApi.historiaClinica(id)]), [id])
  const [form, setForm] = useState<Formulario | null>(null)
  const [guardada, setGuardada] = useState<HistoriaClinica | null>(null)
  const [estado, setEstado] = useState<{ tipo: 'idle' | 'guardando' | 'ok' | 'error'; msg?: string }>({ tipo: 'idle' })
  const [intentado, setIntentado] = useState(false)

  // El formulario se llena una sola vez por carga; lo que escribe el médico no se sobrescribe.
  const cargada = datos.status === 'ok' ? datos.data : null
  useEffect(() => {
    if (cargada) {
      setGuardada(cargada[1])
      setForm(aFormulario(cargada[1]))
    }
  }, [cargada])

  if (datos.status === 'loading' || (datos.status === 'ok' && !form)) return <Cargando texto="Cargando historia clínica…" />
  if (datos.status === 'error') return <ErrorCarga error={datos.error} onReintentar={datos.recargar} />
  const [paciente] = datos.data
  const f = form!

  const cambiar = (campo: keyof Formulario, valor: string) => {
    setForm({ ...f, [campo]: valor })
    if (estado.tipo === 'ok') setEstado({ tipo: 'idle' })
  }
  const numInvalidos = CAMPOS_NUM.filter((c) => errorDeRango(c.clave, f[c.clave]) !== null)
  const peso = parseDecimal(f.peso_kg)
  const talla = parseDecimal(f.talla_cm)
  const imc = peso && talla && Number.isFinite(peso) && Number.isFinite(talla) ? (peso / (talla / 100) ** 2).toFixed(1) : ''
  const presionInvalida = f.presion_arterial.trim() !== '' && !/^\d{2,3}\/\d{2,3}$/.test(f.presion_arterial.trim())
  const faltantes = !f.diagnostico.trim() || !f.plan_tratamiento.trim() || numInvalidos.length > 0 || presionInvalida

  async function guardar(e: FormEvent) {
    e.preventDefault()
    setIntentado(true)
    if (faltantes) return
    setEstado({ tipo: 'guardando' })
    try {
      setGuardada(await expedienteApi.guardarHistoriaClinica(id, aHistoriaIn(f), guardada !== null))
      setEstado({ tipo: 'ok' })
    } catch (err) {
      setEstado({ tipo: 'error', msg: mensajeDeError(err, 'No se pudo guardar.') })
    }
  }

  const areaTexto = (campo: CampoTexto, rows = 3, invalido = false) => (
    <Textarea
      rows={rows}
      value={f[campo]}
      onChange={(e) => cambiar(campo, e.target.value)}
      aria-invalid={invalido}
      className="aria-invalid:border-error"
    />
  )

  return (
    <>
      <Breadcrumb
        items={[
          { label: 'Pacientes', to: '/pacientes' },
          { label: paciente.folio, to: `/pacientes/${id}` },
          { label: 'Historia clínica' },
        ]}
      />
      <PacienteHeader paciente={paciente} />
      <ExpedienteTabs pacienteId={id} />

      {guardada ? (
        <Callout tipo="info" className="mt-4" titulo={`Elaborada el ${formatFecha(guardada.fecha)} por ${guardada.medico.nombre}`}>
          Cada cambio queda en la bitácora.
        </Callout>
      ) : (
        <Callout tipo="aviso" className="mt-4" titulo="Este paciente todavía no tiene historia clínica">
          Llénala y guárdala para crearla.
        </Callout>
      )}

      <form onSubmit={guardar} noValidate className="mt-4">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-6">
            <Card>
              <CardTitle className="mb-4">Antecedentes</CardTitle>
              <div className="flex flex-col gap-4">
                {ANTECEDENTES.map((a) => (
                  <Field key={a.clave} label={a.label} ayuda={a.ayuda}>
                    {areaTexto(a.clave, 2)}
                  </Field>
                ))}
              </div>
              {paciente.alergias && (
                <p className="mt-3 text-xs text-gris-700">
                  Alergias registradas en el expediente: {paciente.alergias}. Verifica que coincidan.
                </p>
              )}
            </Card>
            <Card>
              <CardTitle className="mb-4">Padecimiento actual</CardTitle>
              {areaTexto('padecimiento_actual', 4)}
            </Card>
          </div>

          <div className="flex min-w-0 flex-col gap-6">
            <Card>
              <CardTitle className="mb-4">Exploración física</CardTitle>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
                <Field label="Tensión arterial">
                  <Input
                    unidad="mmHg"
                    placeholder="120/80"
                    value={f.presion_arterial}
                    invalid={presionInvalida}
                    onChange={(e) => cambiar('presion_arterial', e.target.value)}
                  />
                </Field>
                {CAMPOS_NUM.map((c) => (
                  <Field key={c.clave} label={c.label}>
                    <Input
                      unidad={c.unidad}
                      inputMode={c.entero ? 'numeric' : 'decimal'}
                      value={f[c.clave]}
                      invalid={errorDeRango(c.clave, f[c.clave]) !== null}
                      onChange={(e) => cambiar(c.clave, e.target.value)}
                    />
                  </Field>
                ))}
                <Field label="IMC" ayuda="Se calcula solo.">
                  <Input readOnly value={imc} className="font-mono" />
                </Field>
              </div>
              <Field label="Exploración de la zona" className="mt-4" ayuda="Fototipo, tipo de piel y hallazgos.">
                {areaTexto('exploracion_fisica', 4)}
              </Field>
            </Card>

            <Card>
              <CardTitle className="mb-4">Diagnóstico y tratamiento</CardTitle>
              <Field label="Diagnóstico" requerido>
                {areaTexto('diagnostico', 2, intentado && !f.diagnostico.trim())}
              </Field>
              <Field label="Plan de tratamiento" requerido className="mt-4">
                {areaTexto('plan_tratamiento', 4, intentado && !f.plan_tratamiento.trim())}
              </Field>
              <Field label="Pronóstico" className="mt-4">
                <select
                  className="h-11 w-full rounded-md border border-gris-300 bg-blanco px-3 text-sm focus:border-azul-600 focus:outline-none focus:ring-2 focus:ring-azul-100"
                  value={f.pronostico}
                  onChange={(e) => cambiar('pronostico', e.target.value)}
                >
                  <option value="">Sin definir</option>
                  <option value="bueno">Bueno</option>
                  <option value="reservado">Reservado</option>
                  <option value="malo">Malo</option>
                </select>
              </Field>
            </Card>
          </div>
        </div>

        <div className="mt-6 flex flex-col items-end gap-3">
          {estado.tipo === 'ok' && <Callout tipo="exito" titulo="Historia clínica guardada" className="w-full lg:w-1/2" />}
          {estado.tipo === 'error' && (
            <Callout tipo="aviso" titulo="No se guardó" className="w-full lg:w-1/2">
              {estado.msg}
            </Callout>
          )}
          {intentado && faltantes && (
            <p className="text-sm text-error">
              {presionInvalida
                ? 'Escribe la tensión arterial como 120/80.'
                : numInvalidos.length > 0
                  ? `Revisa ${numInvalidos.map((c) => `${c.label.toLowerCase()} (${errorDeRango(c.clave, f[c.clave])})`).join(', ')}.`
                  : 'Completa diagnóstico y plan de tratamiento.'}
            </p>
          )}
          <div className="flex gap-3">
            <Button type="button" variant="outline" onClick={() => navigate(`/pacientes/${id}`)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={estado.tipo === 'guardando'}>
              {estado.tipo === 'guardando' ? 'Guardando…' : 'Guardar historia clínica'}
            </Button>
          </div>
        </div>
      </form>
    </>
  )
}
