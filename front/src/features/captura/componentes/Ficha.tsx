import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { PillGroup, Segmented } from '@/components/ui/segmented'
import { backend } from '@/lib/backend'
import type { Paciente, PacienteUpdate } from '@/lib/esquemas'
import { edad, nombreCompleto, SIN_ALERGIAS, sinAlergias } from '@/features/expediente/tipos'
import { fechaLocal, formatFecha } from '@/lib/utils'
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

const selectCls =
  'h-11 w-full rounded-md border border-gris-300 bg-blanco px-3 text-sm focus:border-azul-600 focus:outline-none focus:ring-2 focus:ring-azul-100'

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
    tieneAlergias: alergias === '' ? null : sinAlergias(alergias) ? 'no' : 'si',
    alergias: sinAlergias(alergias) ? '' : alergias,
  }
}

const texto = (v: string) => v.trim() || null

/** PATCH: solo lo que el paciente cambió respecto a lo que hay en el servidor. */
function cambios(p: Paciente, f: FormFicha, paso: number): PacienteUpdate {
  const nuevo: PacienteUpdate =
    paso === 0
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
        }
      : { alergias: f.tieneAlergias === 'no' ? SIN_ALERGIAS : texto(f.alergias) }
  const actual = p as unknown as Record<string, unknown>
  return Object.fromEntries(Object.entries(nuevo).filter(([k, v]) => (actual[k] ?? null) !== v)) as PacienteUpdate
}

function validar(f: FormFicha, paso: number, hoy: string): string | null {
  if (paso === 0) {
    if (!f.nombre.trim() || !f.apellidos.trim() || !f.fecha_nacimiento || !f.sexo || !f.telefono.trim() || !f.contacto_emergencia.trim())
      return 'Completa los campos marcados con *.'
    if (f.fecha_nacimiento > hoy) return 'La fecha de nacimiento no puede ser futura.'
    if (f.correo.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.correo.trim())) return 'Revisa el correo electrónico (ej. nombre@correo.com).'
  }
  if (paso === 1) {
    if (f.tieneAlergias === null) return 'Contesta si tienes alergias.'
    if (f.tieneAlergias === 'si' && !f.alergias.trim()) return 'Escribe a qué eres alérgico(a).'
  }
  return null
}

/**
 * Ficha por pasos que llena el paciente (Figma 141:568). Cada "Siguiente" guarda lo que cambió con
 * backend.captura.guardarFicha; al confirmar el último paso se pasa a las firmas.
 */
export function Ficha({
  sesionId,
  paciente: inicial,
  siguienteFirma,
  onSalir,
  onTerminar,
}: {
  sesionId: string
  paciente: Paciente
  /** Qué firma sigue después de la ficha (para el aviso del último paso). */
  siguienteFirma: string
  onSalir: () => void
  onTerminar: () => void
}) {
  const [paciente, setPaciente] = useState(inicial)
  const [form, setForm] = useState(() => desdePaciente(inicial))
  const [paso, setPaso] = useState(0)
  const [declara, setDeclara] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const hoy = fechaLocal(new Date())

  const poner = <K extends keyof FormFicha>(campo: K, valor: FormFicha[K]) => {
    setForm((f) => ({ ...f, [campo]: valor }))
    setError(null)
  }
  const ir = (p: number) => {
    setPaso(p)
    setError(null)
  }

  async function siguiente() {
    if (guardando) return
    if (paso === 2) {
      if (!declara) return setError('Marca la casilla para confirmar que la información es verdadera.')
      return onTerminar()
    }
    const problema = validar(form, paso, hoy)
    if (problema) return setError(problema)
    const datos = cambios(paciente, form, paso)
    if (Object.keys(datos).length > 0) {
      setGuardando(true)
      try {
        setPaciente(await backend.captura.guardarFicha(sesionId, datos))
      } catch (e) {
        setGuardando(false)
        return setError(`No se pudo guardar. ${e instanceof Error ? e.message : 'Intenta de nuevo.'}`)
      }
      setGuardando(false)
    }
    ir(paso + 1)
  }

  const titulo = ['Tus datos generales', 'Tus antecedentes', 'Revisa y confirma'][paso]
  const subtitulo = [
    'Revisa tu nombre y completa lo que falta. Los campos con * son obligatorios.',
    'Contesta Sí o No. Si contestas Sí, escribe cuáles.',
    'Si algo está mal, toca Editar. Al confirmar, la ficha se guarda en tu expediente.',
  ][paso]

  return (
    <MarcoCaptura
      paso={paso}
      pie={
        <>
          <Button variant="outline" className="h-14 px-6 text-base" onClick={paso === 0 ? onSalir : () => ir(paso - 1)} disabled={guardando}>
            {paso === 0 ? 'Salir' : 'Atrás'}
          </Button>
          <p className="mx-auto text-sm text-gris-700">Paso {paso + 1} de 3 · Se guarda al avanzar</p>
          <Button className="h-14 px-6 text-base" onClick={siguiente} disabled={guardando}>
            {guardando ? 'Guardando…' : paso === 2 ? 'Confirmar y continuar' : 'Siguiente'}
          </Button>
        </>
      }
    >
      <h1 className="font-display text-2xl font-semibold">{titulo}</h1>
      <p className="mt-1 text-gris-700">{subtitulo}</p>
      {error && (
        <Callout tipo="aviso" titulo={error} className="mt-4 border-error bg-error-bg" />
      )}

      {paso === 0 && (
        <Card className="mt-4 grid gap-x-6 gap-y-4 p-6 landscape:grid-cols-3 portrait:grid-cols-2">
          <Field label="Nombre(s)" requerido>
            <Input value={form.nombre} onChange={(e) => poner('nombre', e.target.value)} autoComplete="given-name" />
          </Field>
          <Field label="Apellidos" requerido>
            <Input value={form.apellidos} onChange={(e) => poner('apellidos', e.target.value)} autoComplete="family-name" />
          </Field>
          <Field label="Fecha de nacimiento" requerido>
            <Input type="date" max={hoy} value={form.fecha_nacimiento} onChange={(e) => poner('fecha_nacimiento', e.target.value)} className="font-mono" />
          </Field>
          <div>
            <p className="mb-1.5 text-sm font-semibold">
              Sexo<span className="ml-0.5 text-error">*</span>
            </p>
            <PillGroup ariaLabel="Sexo" value={form.sexo} onChange={(v) => poner('sexo', v)} options={SEXOS} />
          </div>
          <Field label="Estado civil">
            <select className={selectCls} value={form.estado_civil} onChange={(e) => poner('estado_civil', e.target.value)}>
              <option value="">Selecciona</option>
              {[...new Set([...ESTADOS_CIVILES, form.estado_civil].filter(Boolean))].map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Teléfono celular" requerido>
            <Input type="tel" inputMode="tel" value={form.telefono} onChange={(e) => poner('telefono', e.target.value)} autoComplete="tel" />
          </Field>
          <Field label="Correo electrónico">
            <Input type="email" value={form.correo} onChange={(e) => poner('correo', e.target.value)} autoComplete="email" />
          </Field>
          <Field label="Ocupación">
            <Input value={form.ocupacion} onChange={(e) => poner('ocupacion', e.target.value)} />
          </Field>
          <Field label="Domicilio" className="landscape:col-span-2">
            <Input value={form.domicilio} onChange={(e) => poner('domicilio', e.target.value)} autoComplete="street-address" />
          </Field>
          <Field label="Contacto de emergencia" requerido ayuda="Nombre y teléfono">
            <Input value={form.contacto_emergencia} onChange={(e) => poner('contacto_emergencia', e.target.value)} />
          </Field>
        </Card>
      )}

      {paso === 1 && (
        <Card className="mt-4 p-6">
          <h2 className="font-display text-lg font-semibold">Personales patológicos</h2>
          <div className="mt-3 flex flex-wrap items-center gap-4 border-b border-gris-100 pb-4">
            <span className="w-32 text-base">Alergias</span>
            <Segmented
              ariaLabel="¿Tienes alergias?"
              tamano="grande"
              value={form.tieneAlergias}
              onChange={(v) => poner('tieneAlergias', v)}
              options={[
                { value: 'no', label: 'No' },
                { value: 'si', label: 'Sí' },
              ]}
            />
            {form.tieneAlergias === 'si' && (
              <Input
                aria-label="¿A qué eres alérgico(a)?"
                placeholder="Ej. penicilina, látex"
                className="h-14 max-w-80 flex-1 text-base"
                value={form.alergias}
                onChange={(e) => poner('alergias', e.target.value)}
                autoFocus
              />
            )}
          </div>
          <p className="mt-4 text-sm text-gris-500">Tu médico revisará contigo el resto de tus antecedentes en la consulta.</p>
        </Card>
      )}

      {paso === 2 && (
        <Card className="mt-4 p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold">Tu información</h2>
            <Button variant="ghost" size="sm" onClick={() => ir(0)}>
              Editar
            </Button>
          </div>
          <dl className="mt-2 grid landscape:grid-cols-2 landscape:gap-x-10">
            {(
              [
                ['Nombre', nombreCompleto(paciente)],
                [
                  'Fecha de nacimiento',
                  paciente.fecha_nacimiento ? `${formatFecha(paciente.fecha_nacimiento)} · ${edad(paciente.fecha_nacimiento)} años` : '—',
                ],
                ['Sexo', paciente.sexo ? SEXO_TEXTO[paciente.sexo] : '—'],
                ['Teléfono', paciente.telefono ?? '—'],
                ['Correo', paciente.correo ?? '—'],
                ['Domicilio', paciente.domicilio ?? '—'],
                ['Contacto de emergencia', paciente.contacto_emergencia ?? '—'],
                ['Alergias', paciente.alergias ?? '—'],
              ] as const
            ).map(([etiqueta, valor]) => (
              <div key={etiqueta} className="flex items-baseline justify-between gap-4 border-b border-gris-100 py-3">
                <dt className="text-sm text-gris-500">{etiqueta}</dt>
                <dd className="text-right">{valor}</dd>
              </div>
            ))}
          </dl>
          <label className="mt-5 flex min-h-11 items-center gap-3">
            <input type="checkbox" className="size-5 accent-azul-600" checked={declara} onChange={(e) => (setDeclara(e.target.checked), setError(null))} />
            Declaro que la información es verdadera
          </label>
          <p className="mt-1 text-sm text-gris-500">Después, falta leer y firmar {siguienteFirma}.</p>
        </Card>
      )}
    </MarcoCaptura>
  )
}
