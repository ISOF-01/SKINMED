import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { expedienteApi, mensajeDeError } from '@/features/expediente/api'
import { useAsync } from '@/lib/useAsync'
import { backend } from '@/lib/backend'
import { descargarArchivo } from '@/lib/descargar'
import { FileDown, History, Loader2 } from 'lucide-react'
import { Breadcrumb } from '@/features/expediente/componentes/Breadcrumb'
import { ErrorCarga, EsqueletoExpediente, SkeletonFormulario, SkeletonTarjeta } from '@/features/expediente/componentes/Estados'
import { PacienteHeader } from '@/features/expediente/componentes/PacienteHeader'
import { ExpedienteTabs } from '@/features/expediente/componentes/ExpedienteTabs'
import { CambiosHistoria } from '@/features/expediente/componentes/CambiosHistoria'
import {
  faltanDetalles,
  ginecoDe,
  heredoDe,
  heredoParaGuardar,
  noPatologicosDe,
  noPatologicosParaGuardar,
  patologicosDe,
  patologicosParaGuardar,
  SeccionGineco,
  SeccionHeredofamiliares,
  SeccionNoPatologicos,
  SeccionPatologicos,
  type RespuestaAlergias,
} from '@/features/expediente/componentes/Antecedentes'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { PillGroup } from '@/components/ui/segmented'
import { Textarea } from '@/components/ui/textarea'
import { fechaLocal, formatFecha, parseDecimal } from '@/lib/utils'
import { errorDeRango } from '@/features/expediente/rangos'
import { SIN_ALERGIAS, sinAlergias, type HistoriaClinica, type HistoriaIn, type Paciente } from '@/features/expediente/tipos'
import type { ExploracionSistemas, GinecoObstetricos, Heredofamiliar, NoPatologicos, Patologicos } from '@/lib/esquemas'
import { Select } from '@/components/ui/select'

/**
 * Historia clínica (GET/POST/PATCH /pacientes/{id}/historia-clinica), con el formato en papel y de Figma
 * ("Expediente > Historia clínica"): antecedentes Sí/No con detalle, presión de ambos brazos, fototipo,
 * tipo de piel y exploración por sistemas. Las alergias se guardan en el paciente (encabezado del expediente).
 */
type CampoTexto =
  | 'padecimiento_actual'
  | 'presion_arterial_derecha'
  | 'presion_arterial_izquierda'
  | 'exploracion_fisica'
  | 'diagnostico'
  | 'plan_tratamiento'
type CampoNum = 'frecuencia_cardiaca' | 'frecuencia_respiratoria' | 'temperatura_c' | 'peso_kg' | 'talla_cm'
/** Texto libre de antes de los antecedentes Sí/No: se conserva y se puede seguir editando como observaciones. */
type CampoLibre =
  | 'antecedentes_heredofamiliares'
  | 'antecedentes_patologicos'
  | 'antecedentes_no_patologicos'
  | 'antecedentes_gineco_obstetricos'
type Fototipo = NonNullable<HistoriaIn['fototipo']>
type TipoPiel = NonNullable<HistoriaIn['tipo_piel']>
type Pronostico = NonNullable<HistoriaIn['pronostico']>

const TEXTOS: CampoTexto[] = [
  'padecimiento_actual',
  'presion_arterial_derecha',
  'presion_arterial_izquierda',
  'exploracion_fisica',
  'diagnostico',
  'plan_tratamiento',
]
const LIBRES: CampoLibre[] = [
  'antecedentes_heredofamiliares',
  'antecedentes_patologicos',
  'antecedentes_no_patologicos',
  'antecedentes_gineco_obstetricos',
]
const CAMPOS_NUM: { clave: CampoNum; label: string; unidad: string; entero?: boolean }[] = [
  { clave: 'frecuencia_cardiaca', label: 'Frec. cardiaca', unidad: 'lpm', entero: true },
  { clave: 'frecuencia_respiratoria', label: 'Frec. respiratoria', unidad: 'rpm', entero: true },
  { clave: 'temperatura_c', label: 'Temperatura', unidad: '°C' },
  { clave: 'peso_kg', label: 'Peso', unidad: 'kg' },
  { clave: 'talla_cm', label: 'Talla', unidad: 'cm', entero: true },
]
const FOTOTIPOS: Fototipo[] = ['I', 'II', 'III', 'IV', 'V', 'VI']
const TIPOS_PIEL: { value: TipoPiel; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'seca', label: 'Seca' },
  { value: 'grasa', label: 'Grasa' },
  { value: 'mixta', label: 'Mixta' },
  { value: 'sensible', label: 'Sensible' },
]
const SISTEMAS: { clave: keyof ExploracionSistemas; label: string }[] = [
  { clave: 'circulatorio', label: 'Sistema circulatorio' },
  { clave: 'nervioso', label: 'Sistema nervioso' },
  { clave: 'respiratorio', label: 'Sistema respiratorio' },
  { clave: 'digestivo', label: 'Sistema digestivo' },
  { clave: 'oseo', label: 'Sistema óseo' },
]
const PRESION = /^\d{2,3}\/\d{2,3}$/

interface Formulario {
  textos: Record<CampoTexto, string>
  libres: Record<CampoLibre, string>
  nums: Record<CampoNum, string>
  heredo: Heredofamiliar[]
  patologicos: Patologicos
  noPatologicos: NoPatologicos
  gineco: GinecoObstetricos
  sistemas: Record<keyof ExploracionSistemas, string>
  fototipo: Fototipo | null
  tipoPiel: TipoPiel | null
  pronostico: Pronostico | ''
  alergias: RespuestaAlergias
}

const alergiasDe = (p: Paciente): RespuestaAlergias => {
  const t = p.alergias?.trim() ?? ''
  return { presente: t === '' ? null : !sinAlergias(t), detalle: sinAlergias(t) ? '' : t }
}
const alergiasParaGuardar = (a: RespuestaAlergias) =>
  a.presente === null ? null : a.presente ? a.detalle.trim() || null : SIN_ALERGIAS

function aFormulario(h: HistoriaClinica | null, p: Paciente): Formulario {
  return {
    textos: Object.fromEntries(TEXTOS.map((c) => [c, h?.[c] ?? ''])) as Formulario['textos'],
    libres: Object.fromEntries(LIBRES.map((c) => [c, h?.[c] ?? ''])) as Formulario['libres'],
    nums: Object.fromEntries(CAMPOS_NUM.map(({ clave }) => [clave, h?.[clave] == null ? '' : String(h[clave])])) as Formulario['nums'],
    heredo: heredoDe(h?.heredofamiliares),
    patologicos: patologicosDe(h?.patologicos),
    noPatologicos: noPatologicosDe(h?.no_patologicos),
    gineco: ginecoDe(h?.gineco_obstetricos),
    sistemas: Object.fromEntries(SISTEMAS.map(({ clave }) => [clave, h?.exploracion_sistemas?.[clave] ?? ''])) as Formulario['sistemas'],
    fototipo: h?.fototipo ?? null,
    tipoPiel: h?.tipo_piel ?? null,
    pronostico: h?.pronostico ?? '',
    alergias: alergiasDe(p),
  }
}

function aHistoriaIn(f: Formulario, conGineco: boolean): HistoriaIn {
  const texto = (v: string) => v.trim() || null
  const body: HistoriaIn = {
    heredofamiliares: heredoParaGuardar(f.heredo),
    patologicos: patologicosParaGuardar(f.patologicos),
    no_patologicos: noPatologicosParaGuardar(f.noPatologicos),
    exploracion_sistemas: Object.fromEntries(SISTEMAS.map(({ clave }) => [clave, texto(f.sistemas[clave])])) as ExploracionSistemas,
    fototipo: f.fototipo,
    tipo_piel: f.tipoPiel,
    pronostico: f.pronostico || null,
  }
  if (conGineco) body.gineco_obstetricos = { ...f.gineco, metodo_anticonceptivo: f.gineco.metodo_anticonceptivo?.trim() || null }
  for (const c of TEXTOS) body[c] = texto(f.textos[c])
  for (const c of LIBRES) body[c] = texto(f.libres[c])
  for (const { clave } of CAMPOS_NUM) body[clave] = parseDecimal(f.nums[clave])
  return body
}

export function HistoriaClinicaPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const datos = useAsync(() => Promise.all([expedienteApi.paciente(id), expedienteApi.historiaClinica(id)]), [id])
  const [form, setForm] = useState<Formulario | null>(null)
  const [guardada, setGuardada] = useState<HistoriaClinica | null>(null)
  const [paciente, setPaciente] = useState<Paciente | null>(null)
  const [estado, setEstado] = useState<{ tipo: 'idle' | 'guardando' | 'ok' | 'error'; msg?: string }>({ tipo: 'idle' })
  const [intentado, setIntentado] = useState(false)
  const [descargando, setDescargando] = useState(false)
  const [errorPdf, setErrorPdf] = useState<string | null>(null)
  const [verCambios, setVerCambios] = useState(false)

  // El formulario se llena una sola vez por carga; lo que escribe el médico no se sobrescribe.
  const cargada = datos.status === 'ok' ? datos.data : null
  useEffect(() => {
    if (cargada) {
      setPaciente(cargada[0])
      setGuardada(cargada[1])
      setForm(aFormulario(cargada[1], cargada[0]))
    }
  }, [cargada])

  if (datos.status === 'loading' || (datos.status === 'ok' && (!form || !paciente)))
    return (
      <EsqueletoExpediente pacienteId={id} seccion="Historia clínica" texto="Cargando historia clínica…">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-6">
            <SkeletonTarjeta lineas={5} />
            <SkeletonTarjeta lineas={6} />
          </div>
          <div className="flex flex-col gap-6">
            <SkeletonFormulario campos={6} />
            <SkeletonTarjeta lineas={4} />
          </div>
        </div>
      </EsqueletoExpediente>
    )
  if (datos.status === 'error') return <ErrorCarga error={datos.error} onReintentar={datos.recargar} />
  const f = form!
  const p = paciente!
  const conGineco = p.sexo !== 'M'
  const hoy = fechaLocal(new Date())

  // El PDF se arma con lo guardado: si hay cambios en pantalla, se avisa.
  const cambiosSinGuardar =
    guardada !== null &&
    (JSON.stringify(aHistoriaIn(f, conGineco)) !== JSON.stringify(aHistoriaIn(aFormulario(guardada, p), conGineco)) ||
      alergiasParaGuardar(f.alergias) !== (p.alergias ?? null))

  async function descargarPdf() {
    setDescargando(true)
    setErrorPdf(null)
    try {
      descargarArchivo(await backend.historiaClinica.pdf(id), `historia-clinica-${p.folio}.pdf`)
    } catch (err) {
      setErrorPdf(mensajeDeError(err, 'No se pudo generar el PDF.'))
    } finally {
      setDescargando(false)
    }
  }

  const poner = (cambio: Partial<Formulario>) => {
    setForm({ ...f, ...cambio })
    if (estado.tipo === 'ok') setEstado({ tipo: 'idle' })
  }
  const ponerTexto = (campo: CampoTexto, valor: string) => poner({ textos: { ...f.textos, [campo]: valor } })

  const numInvalidos = CAMPOS_NUM.filter((c) => errorDeRango(c.clave, f.nums[c.clave]) !== null)
  const peso = parseDecimal(f.nums.peso_kg)
  const talla = parseDecimal(f.nums.talla_cm)
  const imc = peso && talla && Number.isFinite(peso) && Number.isFinite(talla) ? (peso / (talla / 100) ** 2).toFixed(1) : ''
  const presionInvalida = (['presion_arterial_derecha', 'presion_arterial_izquierda'] as const).some(
    (c) => f.textos[c].trim() !== '' && !PRESION.test(f.textos[c].trim()),
  )
  const drogas = f.noPatologicos.drogas
  const drogasInvalidas = !!(drogas.presente && drogas.fecha_inicio && drogas.fecha_fin && drogas.fecha_fin < drogas.fecha_inicio)
  const sinDetalle = [
    ...faltanDetalles(f.patologicos, f.noPatologicos, f.heredo),
    ...(f.alergias.presente && !f.alergias.detalle.trim() ? ['Alergias'] : []),
  ]
  const faltaRequerido = !f.textos.diagnostico.trim() || !f.textos.plan_tratamiento.trim()
  const problema = faltaRequerido
    ? 'Completa diagnóstico y plan de tratamiento.'
    : presionInvalida
      ? 'Escribe la tensión arterial como 120/80.'
      : numInvalidos.length > 0
        ? `Revisa ${numInvalidos.map((c) => `${c.label.toLowerCase()} (${errorDeRango(c.clave, f.nums[c.clave])})`).join(', ')}.`
        : drogasInvalidas
          ? 'En uso de drogas, "Hasta" no puede ser antes de "Desde".'
          : sinDetalle.length > 0
            ? `Escribe el detalle de lo que contestaste con Sí: ${sinDetalle.join(', ')}.`
            : null

  async function guardar(e: FormEvent) {
    e.preventDefault()
    setIntentado(true)
    if (problema) return
    setEstado({ tipo: 'guardando' })
    try {
      // Las alergias son del paciente (encabezado del expediente): se guardan aparte si cambiaron.
      const alergias = alergiasParaGuardar(f.alergias)
      if (alergias !== (p.alergias ?? null)) setPaciente(await backend.pacientes.editar(id, { alergias }))
      setGuardada(await expedienteApi.guardarHistoriaClinica(id, aHistoriaIn(f, conGineco), guardada !== null))
      setEstado({ tipo: 'ok' })
    } catch (err) {
      setEstado({ tipo: 'error', msg: mensajeDeError(err, 'No se pudo guardar.') })
    }
  }

  const areaTexto = (campo: CampoTexto, rows = 3, invalido = false) => (
    <Textarea
      rows={rows}
      value={f.textos[campo]}
      onChange={(e) => ponerTexto(campo, e.target.value)}
      aria-invalid={invalido}
      className="aria-invalid:border-error"
    />
  )
  /** Lo que se escribió como texto libre antes de las preguntas Sí/No: solo aparece si tiene algo. */
  const observaciones = (campo: CampoLibre) =>
    guardada?.[campo] ? (
      <Field label="Observaciones (registro anterior)" className="mt-3">
        <Textarea rows={2} value={f.libres[campo]} onChange={(e) => poner({ libres: { ...f.libres, [campo]: e.target.value } })} />
      </Field>
    ) : null

  return (
    <>
      <Breadcrumb
        items={[
          { label: 'Pacientes', to: '/pacientes' },
          { label: p.folio, to: `/pacientes/${id}` },
          { label: 'Historia clínica' },
        ]}
      />
      <PacienteHeader paciente={p} />
      <ExpedienteTabs pacienteId={id} />

      {guardada ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Callout tipo="info" className="min-w-0 flex-1 basis-72" titulo={`Elaborada el ${formatFecha(guardada.fecha)} por ${guardada.medico.nombre}`}>
            Cada cambio queda en la bitácora, y se guarda lo que decía antes.
          </Callout>
          <div className="flex flex-col items-end gap-1">
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setVerCambios((v) => !v)} aria-expanded={verCambios}>
                <History aria-hidden /> {verCambios ? 'Ocultar cambios' : 'Cambios anteriores'}
              </Button>
              <Button type="button" variant="outline" onClick={descargarPdf} disabled={descargando}>
                {descargando ? <Loader2 className="animate-spin" aria-hidden /> : <FileDown aria-hidden />}
                {descargando ? 'Preparando PDF…' : 'Descargar PDF'}
              </Button>
            </div>
            {(errorPdf || cambiosSinGuardar) && (
              <p className={errorPdf ? 'text-xs text-error' : 'text-xs text-gris-500'}>
                {errorPdf ?? 'Guarda primero: el PDF lleva lo guardado.'}
              </p>
            )}
          </div>
        </div>
      ) : (
        <Callout tipo="aviso" className="mt-4" titulo="Este paciente todavía no tiene historia clínica">
          Llénala y guárdala para crearla.
        </Callout>
      )}

      {guardada && verCambios && <CambiosHistoria pacienteId={id} actual={guardada} />}

      <form onSubmit={guardar} noValidate className="mt-4">
        {/* Las dos tablas del papel van a todo el ancho: no caben en media columna. */}
        <div className="mb-6 flex flex-col gap-6">
          <Card>
            <CardTitle className="mb-1">Antecedentes familiares y hereditarios</CardTitle>
            <p className="mb-3 text-sm text-gris-500">Marca qué familiar tiene cada enfermedad.</p>
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
              <SeccionHeredofamiliares valor={f.heredo} onChange={(heredo) => poner({ heredo })} marcarFaltantes={intentado} />
              {/* "Observaciones" del papel (antes, el texto libre de heredofamiliares). */}
              <Field label="Observaciones">
                <Textarea
                  rows={6}
                  value={f.libres.antecedentes_heredofamiliares}
                  onChange={(e) => poner({ libres: { ...f.libres, antecedentes_heredofamiliares: e.target.value } })}
                />
              </Field>
            </div>
          </Card>
          <Card>
            <CardTitle className="mb-1">Antecedentes personales patológicos</CardTitle>
            <p className="mb-2 text-sm text-gris-500">Si contestas Sí, escribe la fecha o el detalle.</p>
            <SeccionPatologicos
              valor={f.patologicos}
              onChange={(patologicos) => poner({ patologicos })}
              alergias={f.alergias}
              onAlergias={(alergias) => poner({ alergias })}
              marcarFaltantes={intentado}
              className="grid grid-cols-1 gap-x-10 md:grid-cols-2"
            />
            {observaciones('antecedentes_patologicos')}
          </Card>
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-6">
            <Card>
              <CardTitle className="mb-2">Antecedentes no patológicos</CardTitle>
              <SeccionNoPatologicos valor={f.noPatologicos} onChange={(noPatologicos) => poner({ noPatologicos })} marcarFaltantes={intentado} />
              {observaciones('antecedentes_no_patologicos')}
            </Card>
            {conGineco && (
              <Card>
                <CardTitle className="mb-4">Gineco-obstétricos</CardTitle>
                <SeccionGineco valor={f.gineco} onChange={(gineco) => poner({ gineco })} hoy={hoy} />
                {observaciones('antecedentes_gineco_obstetricos')}
              </Card>
            )}
            <Card>
              <CardTitle className="mb-4">Padecimiento actual</CardTitle>
              {areaTexto('padecimiento_actual', 4)}
            </Card>
          </div>

          <div className="flex min-w-0 flex-col gap-6">
            <Card>
              <CardTitle className="mb-4">Exploración física</CardTitle>
              {/* Renglón propio: en tres columnas no cabe "120/80 mmHg". */}
              <div className="mb-4 grid grid-cols-2 gap-4">
                {(
                  [
                    ['presion_arterial_derecha', 'T.A. brazo derecho'],
                    ['presion_arterial_izquierda', 'T.A. brazo izquierdo'],
                  ] as const
                ).map(([campo, label]) => (
                  <Field key={campo} label={label}>
                    <Input
                      unidad="mmHg"
                      placeholder="120/80"
                      value={f.textos[campo]}
                      invalid={f.textos[campo].trim() !== '' && !PRESION.test(f.textos[campo].trim())}
                      onChange={(e) => ponerTexto(campo, e.target.value)}
                    />
                  </Field>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
                {CAMPOS_NUM.map((c) => (
                  <Field key={c.clave} label={c.label}>
                    <Input
                      unidad={c.unidad}
                      inputMode={c.entero ? 'numeric' : 'decimal'}
                      value={f.nums[c.clave]}
                      invalid={errorDeRango(c.clave, f.nums[c.clave]) !== null}
                      onChange={(e) => poner({ nums: { ...f.nums, [c.clave]: e.target.value } })}
                    />
                  </Field>
                ))}
                <Field label="IMC" ayuda="Se calcula solo.">
                  <Input readOnly value={imc} className="font-mono" />
                </Field>
              </div>
              {guardada?.presion_arterial && (
                <p className="mt-2 text-xs text-gris-700">
                  Registro anterior sin brazo: <span className="font-mono">{guardada.presion_arterial} mmHg</span>
                </p>
              )}
              <div className="mt-4">
                <p className="mb-1.5 text-sm font-semibold">Fototipo (Fitzpatrick)</p>
                <PillGroup
                  ariaLabel="Fototipo"
                  value={f.fototipo}
                  onChange={(fototipo) => poner({ fototipo: fototipo === f.fototipo ? null : fototipo })}
                  options={FOTOTIPOS.map((v) => ({ value: v, label: v }))}
                />
              </div>
              <div className="mt-4">
                <p className="mb-1.5 text-sm font-semibold">Tipo de piel</p>
                <PillGroup
                  ariaLabel="Tipo de piel"
                  value={f.tipoPiel}
                  onChange={(tipoPiel) => poner({ tipoPiel: tipoPiel === f.tipoPiel ? null : tipoPiel })}
                  options={TIPOS_PIEL}
                />
              </div>
              <Field label="Exploración de la zona" className="mt-4">
                {areaTexto('exploracion_fisica', 4)}
              </Field>
            </Card>

            <Card>
              <CardTitle className="mb-4">Exploración por sistemas</CardTitle>
              <div className="flex flex-col gap-4">
                {SISTEMAS.map(({ clave, label }) => (
                  <Field key={clave} label={label}>
                    <Textarea
                      rows={2}
                      value={f.sistemas[clave]}
                      onChange={(e) => poner({ sistemas: { ...f.sistemas, [clave]: e.target.value } })}
                    />
                  </Field>
                ))}
              </div>
            </Card>

            <Card>
              <CardTitle className="mb-4">Diagnóstico y tratamiento</CardTitle>
              <Field label="Diagnóstico" requerido>
                {areaTexto('diagnostico', 2, intentado && !f.textos.diagnostico.trim())}
              </Field>
              <Field label="Plan de tratamiento" requerido className="mt-4">
                {areaTexto('plan_tratamiento', 4, intentado && !f.textos.plan_tratamiento.trim())}
              </Field>
              <Field label="Pronóstico" className="mt-4">
                <Select
                  value={f.pronostico}
                  onChange={(e) => poner({ pronostico: e.target.value as Pronostico | '' })}
                >
                  <option value="">Sin definir</option>
                  <option value="bueno">Bueno</option>
                  <option value="reservado">Reservado</option>
                  <option value="malo">Malo</option>
                </Select>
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
          {intentado && problema && <p className="text-sm text-error">{problema}</p>}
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
