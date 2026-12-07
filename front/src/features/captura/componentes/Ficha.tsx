import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { PillGroup } from '@/components/ui/segmented'
import { Select } from '@/components/ui/select'
import { backend } from '@/lib/backend'
import type { AntecedentesCapturaIn, HistoriaClinica, Paciente, PacienteIn, PacienteUpdate } from '@/lib/esquemas'
import { useAsync } from '@/lib/useAsync'
import { expedienteApi } from '@/features/expediente/api'
import { Cargando, ErrorCarga } from '@/features/expediente/componentes/Estados'
import {
  faltanDetalles,
  ginecoDe,
  heredoDe,
  heredoParaGuardar,
  nombreFamiliar,
  noPatologicosDe,
  noPatologicosParaGuardar,
  NO_PATOLOGICOS_PACIENTE,
  patologicosDe,
  patologicosParaGuardar,
  PATOLOGICOS_PACIENTE,
  SeccionGineco,
  SeccionHeredofamiliares,
  SeccionNoPatologicos,
  SeccionPatologicos,
} from '@/features/expediente/componentes/Antecedentes'
import { edad, nombreCompleto, SIN_ALERGIAS, sinAlergias } from '@/features/expediente/tipos'
import { ENTIDADES, ESCOLARIDADES, GRUPOS_SANGUINEOS, type GrupoSanguineo } from '@/features/pacientes/tipos'
import { PanelFirma } from '@/features/consentimientos/componentes/PanelFirma'
import type { Firma } from '@/features/consentimientos/tipos'
import { cn, fechaLocal, formatFecha } from '@/lib/utils'
import { ACEPTACION_AVISO, avisoEnTexto, seccionesDelAviso, TITULO_AVISO, VERSION_AVISO } from '../avisoPrivacidad'
import { MarcoCaptura } from './MarcoCaptura'

type Sexo = NonNullable<Paciente['sexo']>

/** Campos que el paciente revisa en la ficha (los de PacienteUpdate, sin `activo`). */
interface FormFicha {
  nombre: string
  apellidos: string
  fecha_nacimiento: string
  sexo: Sexo | null
  estado_civil: string
  telefono: string
  correo: string
  ocupacion: string
  domicilio: string
  contacto_emergencia: string
  lugar_nacimiento: string
  entidad: string
  escolaridad: string
  grupo_sanguineo: GrupoSanguineo | ''
  /** null = el paciente todavía no contesta la pregunta de alergias */
  tieneAlergias: 'si' | 'no' | null
  alergias: string
}

const ESTADOS_CIVILES = ['Soltera(o)', 'Casada(o)', 'Unión libre', 'Divorciada(o)', 'Viuda(o)']
const SEXOS: { value: Sexo; label: string }[] = [
  { value: 'F', label: 'Femenino' },
  { value: 'M', label: 'Masculino' },
  { value: 'O', label: 'Otro' },
]
const SEXO_TEXTO: Record<Sexo, string> = { F: 'Femenino', M: 'Masculino', O: 'Otro' }

function desdePaciente(p: Paciente): FormFicha {
  const alergias = p.alergias?.trim() ?? ''
  return {
    nombre: p.nombre,
    apellidos: p.apellidos,
    fecha_nacimiento: p.fecha_nacimiento ?? '',
    sexo: p.sexo,
    estado_civil: p.estado_civil ?? '',
    telefono: p.telefono ?? '',
    correo: p.correo ?? '',
    ocupacion: p.ocupacion ?? '',
    domicilio: p.domicilio ?? '',
    contacto_emergencia: p.contacto_emergencia ?? '',
    lugar_nacimiento: p.lugar_nacimiento ?? '',
    entidad: p.entidad ?? '',
    escolaridad: p.escolaridad ?? '',
    grupo_sanguineo: p.grupo_sanguineo ?? '',
    tieneAlergias: alergias === '' ? null : sinAlergias(alergias) ? 'no' : 'si',
    alergias: sinAlergias(alergias) ? '' : alergias,
  }
}

/** Ficha vacía: paciente nuevo que todavía no existe en el backend. */
const FICHA_VACIA: FormFicha = {
  nombre: '',
  apellidos: '',
  fecha_nacimiento: '',
  sexo: null,
  estado_civil: '',
  telefono: '',
  correo: '',
  ocupacion: '',
  domicilio: '',
  contacto_emergencia: '',
  lugar_nacimiento: '',
  entidad: '',
  escolaridad: '',
  grupo_sanguineo: '',
  tieneAlergias: null,
  alergias: '',
}

const texto = (v: string) => v.trim() || null

/** Lo que guarda cada paso: 0 = datos generales, 1 = alergias (van al paciente, no a la historia). */
function datosDelPaso(f: FormFicha, paso: number): PacienteUpdate {
  return paso === 0
    ? {
        nombre: f.nombre.trim(),
        apellidos: f.apellidos.trim(),
        fecha_nacimiento: f.fecha_nacimiento || null,
        sexo: f.sexo,
        estado_civil: texto(f.estado_civil),
        telefono: texto(f.telefono),
        correo: texto(f.correo),
        ocupacion: texto(f.ocupacion),
        domicilio: texto(f.domicilio),
        contacto_emergencia: texto(f.contacto_emergencia),
        lugar_nacimiento: texto(f.lugar_nacimiento),
        entidad: texto(f.entidad),
        escolaridad: texto(f.escolaridad),
        grupo_sanguineo: f.grupo_sanguineo || null,
      }
    : { alergias: f.tieneAlergias === 'no' ? SIN_ALERGIAS : texto(f.alergias) }
}

/** Alta del paciente nuevo con los datos generales del paso 1. */
const datosAlta = (f: FormFicha): PacienteIn => ({ ...datosDelPaso(f, 0), nombre: f.nombre.trim(), apellidos: f.apellidos.trim() })

/** PATCH: solo lo que el paciente cambió respecto a lo que hay en el servidor. */
function cambios(p: Paciente, f: FormFicha, paso: number): PacienteUpdate {
  const nuevo = datosDelPaso(f, paso)
  const actual = p as unknown as Record<string, unknown>
  return Object.fromEntries(Object.entries(nuevo).filter(([k, v]) => (actual[k] ?? null) !== v)) as PacienteUpdate
}

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validar(f: FormFicha, paso: number, hoy: string): string | null {
  if (paso === 0) {
    if (!f.nombre.trim() || !f.apellidos.trim() || !f.fecha_nacimiento || !f.sexo || !f.telefono.trim() || !f.contacto_emergencia.trim())
      return 'Completa los campos marcados con *.'
    if (f.fecha_nacimiento > hoy) return 'La fecha de nacimiento no puede ser futura.'
    if (f.correo.trim() && !CORREO.test(f.correo.trim())) return 'Revisa el correo electrónico (ej. nombre@correo.com).'
  }
  if (paso === 1) {
    if (f.tieneAlergias === null) return 'Contesta si tienes alergias.'
    if (f.tieneAlergias === 'si' && !f.alergias.trim()) return 'Escribe a qué eres alérgico(a).'
  }
  return null
}

/** Antecedentes que contesta el paciente (paso 2); se guardan en su historia clínica. */
interface FormAntecedentes {
  heredo: ReturnType<typeof heredoDe>
  patologicos: ReturnType<typeof patologicosDe>
  noPatologicos: ReturnType<typeof noPatologicosDe>
  gineco: ReturnType<typeof ginecoDe>
}

const antecedentesDe = (h: HistoriaClinica | null): FormAntecedentes => ({
  heredo: heredoDe(h?.heredofamiliares),
  patologicos: patologicosDe(h?.patologicos),
  noPatologicos: noPatologicosDe(h?.no_patologicos),
  gineco: ginecoDe(h?.gineco_obstetricos),
})

function antecedentesParaGuardar(a: FormAntecedentes, conGineco: boolean): AntecedentesCapturaIn {
  return {
    heredofamiliares: heredoParaGuardar(a.heredo),
    patologicos: patologicosParaGuardar(a.patologicos),
    no_patologicos: noPatologicosParaGuardar(a.noPatologicos),
    ...(conGineco ? { gineco_obstetricos: a.gineco } : {}),
  }
}

const textoDeclaracion = (p: Paciente) =>
  [
    'Declaración de veracidad · Ficha del paciente',
    `Yo, ${nombreCompleto(p)} (${p.folio}), declaro que la información de mi ficha (datos generales y antecedentes) es verdadera.`,
    ACEPTACION_AVISO,
    avisoEnTexto(),
  ].join('\n')

/**
 * Ficha por pasos que llena el paciente (Figma "Ficha · Paso 1/2/3"):
 * 1. Datos generales (backend.captura.guardarFicha). Con un paciente nuevo (`paciente = null`), este paso
 *    lo da de alta (backend.pacientes.crear), abre su sesión de captura y avisa con `onCreado`.
 * 2. Antecedentes Sí/No (backend.captura.guardarAntecedentes, en su historia clínica; las alergias van al paciente).
 * 3. Revisa y firma: la firma se guarda como consentimiento tipo 'ficha' (declaración de veracidad y
 *    aceptación del aviso de privacidad, con el texto completo del aviso que leyó).
 * Cada "Siguiente" guarda lo que cambió.
 */
export function Ficha({
  sesionId: sesionInicial,
  paciente: inicial,
  siguienteFirma,
  onCreado,
  onSalir,
  onTerminar,
}: {
  /** null mientras el paciente nuevo no guarda su primer paso. */
  sesionId: string | null
  /** null = paciente nuevo: la ficha empieza vacía. */
  paciente: Paciente | null
  /** Qué firma sigue después de la ficha (para el aviso del último paso). */
  siguienteFirma: string
  /** El paciente nuevo ya se dio de alta y tiene sesión de captura. */
  onCreado?: (paciente: Paciente, sesionId: string) => void
  onSalir: () => void
  onTerminar: () => void
}) {
  const [paciente, setPaciente] = useState<Paciente | null>(inicial)
  const [sesionId, setSesionId] = useState<string | null>(sesionInicial)
  const [form, setForm] = useState(() => (inicial ? desdePaciente(inicial) : FICHA_VACIA))
  // Un paciente nuevo no tiene historia clínica: los antecedentes empiezan vacíos.
  const historia = useAsync(
    () => (inicial ? expedienteApi.historiaClinica(inicial.id) : Promise.resolve(null)),
    [inicial?.id],
  )
  const [antecedentes, setAntecedentes] = useState<FormAntecedentes | null>(null)
  const [guardados, setGuardados] = useState<string>('')
  const [paso, setPaso] = useState(0)
  const [declara, setDeclara] = useState(false)
  const [aceptaAviso, setAceptaAviso] = useState(false)
  const [firma, setFirma] = useState<Firma>({ estado: 'vacia' })
  const [intentado, setIntentado] = useState(false)
  // Cuenta cada intento de avanzar: si el error se repite igual, también hay que volver a mostrarlo.
  const [intentos, setIntentos] = useState(0)
  const arriba = useRef<HTMLDivElement>(null)
  const aviso = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const hoy = fechaLocal(new Date())
  const conGineco = form.sexo !== 'M'

  // Los antecedentes se llenan una sola vez con lo que ya tiene la historia clínica.
  const cargada = historia.status === 'ok' ? historia.data : undefined
  useEffect(() => {
    if (cargada !== undefined) {
      const a = antecedentesDe(cargada)
      setAntecedentes(a)
      setGuardados(JSON.stringify(antecedentesParaGuardar(a, true)))
    }
  }, [cargada])

  const poner = <K extends keyof FormFicha>(campo: K, valor: FormFicha[K]) => {
    setForm((f) => ({ ...f, [campo]: valor }))
    setError(null)
  }
  const ponerAntecedentes = (cambio: Partial<FormAntecedentes>) => {
    setAntecedentes((a) => (a ? { ...a, ...cambio } : a))
    setError(null)
  }
  // Cada paso empieza desde arriba (el contenido se desplaza dentro del marco, no la ventana).
  useEffect(() => {
    arriba.current?.scrollIntoView({ block: 'start' })
  }, [paso])
  // El aviso está arriba del formulario: si el paciente tocó "Siguiente" desde abajo, se lo llevamos a la vista.
  useEffect(() => {
    if (error) aviso.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [error, intentos])

  const ir = (p: number) => {
    setPaso(p)
    setError(null)
    setIntentado(false)
  }

  async function guardarPaso() {
    // Paciente nuevo: el primer "Siguiente" lo da de alta con sus datos generales y abre su sesión de captura.
    let p = paciente
    let sesion = sesionId
    const recienCreado = !p
    if (!p) {
      p = await backend.pacientes.crear(datosAlta(form))
      setPaciente(p)
    }
    if (!sesion) {
      sesion = (await backend.captura.iniciar(p.id)).sesion_id
      setSesionId(sesion)
      onCreado?.(p, sesion)
    }
    if (recienCreado) return

    const datos = cambios(p, form, paso)
    if (Object.keys(datos).length > 0) setPaciente(await backend.captura.guardarFicha(sesion, datos))
    if (paso === 1 && antecedentes) {
      const nuevos = antecedentesParaGuardar(antecedentes, conGineco)
      if (JSON.stringify(antecedentesParaGuardar(antecedentes, true)) !== guardados) {
        await backend.captura.guardarAntecedentes(sesion, nuevos)
        setGuardados(JSON.stringify(antecedentesParaGuardar(antecedentes, true)))
      }
    }
  }

  async function siguiente() {
    if (guardando) return
    setIntentado(true)
    setIntentos((n) => n + 1)
    if (paso === 2) return firmar()
    const problema =
      validar(form, paso, hoy) ??
      (paso === 1 && antecedentes
        ? (() => {
            const faltan = faltanDetalles(antecedentes.patologicos, antecedentes.noPatologicos, antecedentes.heredo, PATOLOGICOS_PACIENTE)
            return faltan.length > 0 ? `Escribe el detalle de lo que contestaste con Sí: ${faltan.join(', ')}.` : null
          })()
        : null)
    if (problema) return setError(problema)
    if (paso === 1 && !antecedentes) return setError('Espera a que carguen tus antecedentes.')
    setGuardando(true)
    try {
      await guardarPaso()
    } catch (e) {
      setGuardando(false)
      return setError(`No se pudo guardar. ${e instanceof Error ? e.message : 'Intenta de nuevo.'}`)
    }
    setGuardando(false)
    ir(paso + 1)
  }

  async function firmar() {
    if (!paciente) return
    if (firma.estado !== 'confirmada') return setError('Firma en el recuadro y toca "Confirmar firma".')
    if (!declara) return setError('Marca la casilla para confirmar que la información es verdadera.')
    if (!aceptaAviso) return setError('Lee el aviso de privacidad y marca la casilla para aceptarlo.')
    setGuardando(true)
    try {
      await backend.consentimientos.crear(paciente.id, {
        tipo: 'ficha',
        texto_carta: textoDeclaracion(paciente),
        firma_base64: firma.imagen,
      })
    } catch (e) {
      setGuardando(false)
      return setError(`No se pudo guardar tu firma. ${e instanceof Error ? e.message : 'Intenta de nuevo.'}`)
    }
    setGuardando(false)
    onTerminar()
  }

  const titulo = ['Tus datos generales', 'Tus antecedentes', 'Revisa y firma'][paso]
  const subtitulo = [
    inicial ? 'Revisa tu nombre y completa lo que falta. Los campos con * son obligatorios.' : 'Escribe tus datos. Los campos con * son obligatorios.',
    'Contesta Sí o No. Si contestas Sí, agrega un detalle.',
    'Si algo está mal, toca Editar. Lee el aviso de privacidad. Al firmar, la ficha se envía a tu expediente.',
  ][paso]

  const familiares =
    antecedentes?.heredo
      .filter((h) => h.familiares.length > 0 && h.enfermedad !== 'Aparentemente sano')
      .map((h) => `${h.enfermedad === 'Otra' && h.parentesco ? h.parentesco : h.enfermedad} (${h.familiares.map(nombreFamiliar).join(', ').toLowerCase()})`) ?? []
  const cirugias = antecedentes?.patologicos.cirugias

  return (
    <MarcoCaptura
      paso={paso}
      pie={
        <>
          <Button variant="outline" className="h-14 px-6 text-base" onClick={paso === 0 ? onSalir : () => ir(paso - 1)} disabled={guardando}>
            {paso === 0 ? 'Salir' : 'Atrás'}
          </Button>
          <p className="mx-auto text-sm text-gris-700">Paso {paso + 1} de 3 · Se guarda al avanzar</p>
          <Button className="h-14 px-6 text-base" onClick={siguiente} disabled={guardando || (paso === 1 && !antecedentes)}>
            {guardando ? 'Guardando…' : paso === 2 ? 'Firmar y continuar' : 'Siguiente'}
          </Button>
        </>
      }
    >
      <div ref={arriba} />
      <h1 className="font-display text-2xl font-semibold">{titulo}</h1>
      <p className="mt-1 text-gris-700">{subtitulo}</p>
      {error && (
        <div ref={aviso} role="alert">
          <Callout tipo="aviso" titulo={error} className="mt-4 border-error bg-error-bg" />
        </div>
      )}

      {paso === 0 && (
        <Card className="mt-4 grid gap-x-6 gap-y-4 p-6 landscape:grid-cols-3 portrait:grid-cols-2">
          <Field label="Nombre(s)" requerido>
            <Input value={form.nombre} onChange={(e) => poner('nombre', e.target.value)} autoComplete="given-name" invalid={intentado && !form.nombre.trim()} />
          </Field>
          <Field label="Apellidos" requerido>
            <Input value={form.apellidos} onChange={(e) => poner('apellidos', e.target.value)} autoComplete="family-name" invalid={intentado && !form.apellidos.trim()} />
          </Field>
          <Field label="Fecha de nacimiento" requerido>
            <Input type="date" max={hoy} value={form.fecha_nacimiento} onChange={(e) => poner('fecha_nacimiento', e.target.value)} className="font-mono" invalid={intentado && (!form.fecha_nacimiento || form.fecha_nacimiento > hoy)} />
          </Field>
          <div>
            <p className={cn('mb-1.5 text-sm font-semibold', intentado && !form.sexo && 'text-error')}>
              Sexo<span className="ml-0.5 text-error">*</span>
              {intentado && !form.sexo && <span className="ml-2 font-normal">Elige una opción</span>}
            </p>
            <PillGroup ariaLabel="Sexo" value={form.sexo} onChange={(v) => poner('sexo', v)} options={SEXOS} />
          </div>
          <Field label="Estado civil">
            <Select value={form.estado_civil} onChange={(e) => poner('estado_civil', e.target.value)}>
              <option value="">Selecciona</option>
              {[...new Set([...ESTADOS_CIVILES, form.estado_civil].filter(Boolean))].map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Teléfono celular" requerido>
            <Input type="tel" inputMode="tel" value={form.telefono} onChange={(e) => poner('telefono', e.target.value)} autoComplete="tel" invalid={intentado && !form.telefono.trim()} />
          </Field>
          <Field label="Correo electrónico">
            <Input type="email" value={form.correo} onChange={(e) => poner('correo', e.target.value)} autoComplete="email" invalid={intentado && !!form.correo.trim() && !CORREO.test(form.correo.trim())} />
          </Field>
          <Field label="Ocupación">
            <Input value={form.ocupacion} onChange={(e) => poner('ocupacion', e.target.value)} />
          </Field>
          <Field label="Escolaridad">
            <Select value={form.escolaridad} onChange={(e) => poner('escolaridad', e.target.value)}>
              <option value="">Selecciona</option>
              {[...new Set([...ESCOLARIDADES, form.escolaridad].filter(Boolean))].map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Lugar de nacimiento">
            <Input value={form.lugar_nacimiento} maxLength={150} onChange={(e) => poner('lugar_nacimiento', e.target.value)} />
          </Field>
          <Field label="Entidad">
            <Select value={form.entidad} onChange={(e) => poner('entidad', e.target.value)}>
              <option value="">Selecciona</option>
              {[...new Set([...ENTIDADES, form.entidad].filter(Boolean))].map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Grupo sanguíneo" ayuda="Si no lo sabes, déjalo vacío.">
            <Select value={form.grupo_sanguineo} onChange={(e) => poner('grupo_sanguineo', e.target.value as GrupoSanguineo | '')}>
              <option value="">No lo sé</option>
              {GRUPOS_SANGUINEOS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Domicilio" className="landscape:col-span-2">
            <Input value={form.domicilio} onChange={(e) => poner('domicilio', e.target.value)} autoComplete="street-address" />
          </Field>
          <Field label="Contacto de emergencia" requerido ayuda="Nombre y teléfono">
            <Input value={form.contacto_emergencia} onChange={(e) => poner('contacto_emergencia', e.target.value)} invalid={intentado && !form.contacto_emergencia.trim()} />
          </Field>
        </Card>
      )}

      {paso === 1 &&
        (historia.status === 'error' ? (
          <ErrorCarga error={historia.error} onReintentar={historia.recargar} />
        ) : !antecedentes ? (
          <Cargando texto="Cargando tus antecedentes…" />
        ) : (
          <div className="mt-4 flex flex-col gap-4">
            <Card className="p-6">
              <h2 className="font-display text-lg font-semibold">Antecedentes familiares</h2>
              <p className="mb-3 text-sm text-gris-700">¿Alguien en tu familia tiene alguna de estas enfermedades? Marca quién.</p>
              <SeccionHeredofamiliares
                tamano="grande"
                valor={antecedentes.heredo}
                onChange={(heredo) => ponerAntecedentes({ heredo })}
                marcarFaltantes={intentado}
              />
            </Card>
            <Card className="p-6">
              <h2 className="font-display text-lg font-semibold">Tus enfermedades y cirugías</h2>
              <p className="text-sm text-gris-700">¿Has tenido alguna? Si recuerdas cuándo, escríbelo.</p>
              <SeccionPatologicos
                tamano="grande"
                claves={PATOLOGICOS_PACIENTE}
                valor={antecedentes.patologicos}
                onChange={(patologicos) => ponerAntecedentes({ patologicos })}
                alergias={{ presente: form.tieneAlergias === null ? null : form.tieneAlergias === 'si', detalle: form.alergias }}
                onAlergias={(a) => {
                  poner('tieneAlergias', a.presente === null ? null : a.presente ? 'si' : 'no')
                  poner('alergias', a.detalle)
                }}
                marcarFaltantes={intentado}
                className="grid gap-x-10 landscape:grid-cols-2"
              />
            </Card>
            <Card className="grid gap-x-10 gap-y-6 p-6 landscape:grid-cols-2">
              <section>
                <h2 className="font-display text-lg font-semibold">Hábitos</h2>
                <SeccionNoPatologicos
                  tamano="grande"
                  claves={NO_PATOLOGICOS_PACIENTE}
                  valor={antecedentes.noPatologicos}
                  onChange={(noPatologicos) => ponerAntecedentes({ noPatologicos })}
                  marcarFaltantes={intentado}
                />
              </section>
              {conGineco && (
                <section>
                  <h2 className="mb-3 font-display text-lg font-semibold">Gineco-obstétricos</h2>
                  <SeccionGineco
                    tamano="grande"
                    completo={false}
                    hoy={hoy}
                    valor={antecedentes.gineco}
                    onChange={(gineco) => ponerAntecedentes({ gineco })}
                  />
                </section>
              )}
            </Card>
          </div>
        ))}

      {paso === 2 && paciente && (
        <Card className="mt-4 grid gap-x-10 gap-y-6 p-6 landscape:grid-cols-2">
          <section>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">Tu información</h2>
              <Button variant="ghost" size="sm" onClick={() => ir(0)} disabled={guardando}>
                Editar
              </Button>
            </div>
            <dl className="mt-2">
              {(
                [
                  ['Nombre', nombreCompleto(paciente)],
                  [
                    'Fecha de nacimiento',
                    paciente.fecha_nacimiento ? `${formatFecha(paciente.fecha_nacimiento)} · ${edad(paciente.fecha_nacimiento)} años` : '—',
                  ],
                  ['Sexo', paciente.sexo ? SEXO_TEXTO[paciente.sexo] : '—'],
                  ['Teléfono', paciente.telefono ?? '—'],
                  ['Contacto de emergencia', paciente.contacto_emergencia ?? '—'],
                  ['Alergias', paciente.alergias ?? '—'],
                  ['Cirugías previas', cirugias?.presente ? cirugias.detalle || 'Sí' : cirugias?.presente === false ? 'No' : '—'],
                  ['Antecedentes familiares', familiares.length ? familiares.join(', ') : 'Ninguno'],
                ] as const
              ).map(([etiqueta, valor]) => (
                <div key={etiqueta} className="flex items-baseline justify-between gap-4 border-b border-gris-100 py-3">
                  <dt className="shrink-0 text-sm text-gris-500">{etiqueta}</dt>
                  <dd className="text-right">{valor}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section>
            <h2 className="font-display text-lg font-semibold">Firma del paciente</h2>
            <div className="mt-3">
              <PanelFirma
                documento="Declaración de veracidad · Ficha del paciente"
                firmante={nombreCompleto(paciente)}
                firma={firma}
                onChange={(f) => (setFirma(f), setError(null))}
                bloqueado={guardando}
              />
            </div>
            <label className="mt-4 flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                className="size-5 accent-azul-600"
                checked={declara}
                disabled={guardando}
                onChange={(e) => (setDeclara(e.target.checked), setError(null))}
              />
              Declaro que la información es verdadera
            </label>
            <p className="mt-1 text-sm text-gris-500">Después de firmar, falta leer y firmar {siguienteFirma}.</p>
          </section>
          <section className="landscape:col-span-2">
            <h2 className="font-display text-lg font-semibold">{TITULO_AVISO}</h2>
            <p className="text-sm text-gris-500">Léelo antes de firmar. {VERSION_AVISO}</p>
            <div className="mt-3 max-h-80 overflow-y-auto rounded-md border border-gris-100 p-4 text-sm leading-relaxed" tabIndex={0}>
              {seccionesDelAviso().map((s) => (
                <div key={s.titulo} className="mb-4 last:mb-0">
                  <h3 className="font-semibold">{s.titulo}</h3>
                  {s.parrafos.map((texto) => (
                    <p key={texto} className="mt-1">
                      {texto}
                    </p>
                  ))}
                </div>
              ))}
            </div>
            <label className="mt-3 flex min-h-11 items-start gap-3">
              <input
                type="checkbox"
                className="mt-0.5 size-5 shrink-0 accent-azul-600"
                checked={aceptaAviso}
                disabled={guardando}
                onChange={(e) => (setAceptaAviso(e.target.checked), setError(null))}
              />
              {ACEPTACION_AVISO}
            </label>
          </section>
        </Card>
      )}
    </MarcoCaptura>
  )
}
