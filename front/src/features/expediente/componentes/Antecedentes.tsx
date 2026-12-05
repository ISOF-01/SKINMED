/**
 * Antecedentes del formato en papel (Figma "Expediente > Historia clínica" y "Ficha · Paso 2"): preguntas Sí/No
 * con un detalle cuando la respuesta es Sí. Los usan la historia clínica (médico) y la ficha en la tablet
 * (paciente, con `tamano="grande"`). Los datos son los del backend: Heredofamiliar, Patologicos, NoPatologicos,
 * GinecoObstetricos (lib/esquemas.ts).
 */
import type { ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Segmented } from '@/components/ui/segmented'
import type { Antecedente, GinecoObstetricos, Heredofamiliar, NoPatologicos, Patologicos } from '@/lib/esquemas'
import { cn } from '@/lib/utils'

type Tamano = 'normal' | 'grande'

// ---------- Catálogos ----------
export const ENFERMEDADES_HEREDO = ['Diabetes', 'Hipertensión', 'Cáncer', 'Enfermedades de la piel']

export const PATOLOGICOS: { clave: keyof Patologicos; etiqueta: string; ejemplo: string }[] = [
  { clave: 'enfermedades_cronicas', etiqueta: 'Enfermedades crónicas', ejemplo: 'Ej. diabetes, hipertensión, tiroides' },
  { clave: 'cirugias', etiqueta: 'Cirugías previas', ejemplo: 'Ej. rinoplastia, 2019' },
  { clave: 'hospitalizaciones', etiqueta: 'Hospitalizaciones', ejemplo: 'Motivo y año' },
  { clave: 'transfusiones', etiqueta: 'Transfusiones', ejemplo: 'Año' },
  { clave: 'traumatismos', etiqueta: 'Traumatismos o fracturas', ejemplo: 'Cuál y año' },
  { clave: 'medicamentos_actuales', etiqueta: 'Medicamentos actuales', ejemplo: 'Nombre y dosis' },
  { clave: 'queloides', etiqueta: 'Queloides o mala cicatrización', ejemplo: 'Dónde' },
]

export const NO_PATOLOGICOS: { clave: keyof NoPatologicos; etiqueta: string; ejemplo: string }[] = [
  { clave: 'tabaquismo', etiqueta: 'Tabaquismo', ejemplo: 'Cigarros al día y desde cuándo' },
  { clave: 'alcoholismo', etiqueta: 'Consumo de alcohol', ejemplo: 'Ej. social, 1 a 2 veces al mes' },
  { clave: 'drogas', etiqueta: 'Uso de drogas', ejemplo: 'Cuál' },
  { clave: 'actividad_fisica', etiqueta: 'Actividad física', ejemplo: 'Ej. 3 veces por semana' },
  { clave: 'exposicion_solar', etiqueta: 'Exposición solar frecuente', ejemplo: 'Ej. trabajo al aire libre, sin protector' },
]

/** Lo que el paciente contesta en la tablet; el médico completa el resto en la historia clínica. */
export const PATOLOGICOS_PACIENTE: (keyof Patologicos)[] = ['enfermedades_cronicas', 'cirugias', 'medicamentos_actuales', 'queloides']
export const NO_PATOLOGICOS_PACIENTE: (keyof NoPatologicos)[] = ['tabaquismo', 'alcoholismo', 'exposicion_solar']

// ---------- Valores completos a partir de lo guardado ----------
/** Las enfermedades del catálogo primero (en su orden) y después las que se hayan guardado aparte. */
export function heredoDe(lista: Heredofamiliar[] | null | undefined): Heredofamiliar[] {
  const guardadas = lista ?? []
  const clave = (s: string) => s.trim().toLowerCase()
  const catalogo = ENFERMEDADES_HEREDO.map(
    (enfermedad) => guardadas.find((h) => clave(h.enfermedad) === clave(enfermedad)) ?? { enfermedad, presente: null, parentesco: null },
  )
  const otras = guardadas.filter((h) => !ENFERMEDADES_HEREDO.some((e) => clave(e) === clave(h.enfermedad)))
  return [...catalogo, ...otras]
}

/** Solo las enfermedades que se contestaron (no se guardan filas vacías). */
export const heredoParaGuardar = (lista: Heredofamiliar[]) =>
  lista
    .filter((h) => h.presente != null || h.parentesco?.trim())
    .map((h) => ({ ...h, parentesco: h.presente ? h.parentesco?.trim() || null : null }))

const vacio = (): Antecedente => ({ presente: null, detalle: null })

export const patologicosDe = (p: Patologicos | null | undefined): Patologicos =>
  Object.fromEntries(PATOLOGICOS.map(({ clave }) => [clave, p?.[clave] ?? vacio()])) as Patologicos

export const noPatologicosDe = (p: NoPatologicos | null | undefined): NoPatologicos => ({
  tabaquismo: p?.tabaquismo ?? vacio(),
  alcoholismo: p?.alcoholismo ?? vacio(),
  drogas: p?.drogas ?? { ...vacio(), fecha_inicio: null, fecha_fin: null },
  actividad_fisica: p?.actividad_fisica ?? vacio(),
  exposicion_solar: p?.exposicion_solar ?? vacio(),
})

export const ginecoDe = (g: GinecoObstetricos | null | undefined): GinecoObstetricos => ({
  fum: null,
  embarazo_actual: null,
  lactancia: null,
  gestas: null,
  partos: null,
  cesareas: null,
  abortos: null,
  metodo_anticonceptivo: null,
  ...g,
})

/** El detalle solo se guarda si la respuesta es Sí: un "No" con detalle viejo confundiría. */
function limpiar<T extends Antecedente>(a: T): T {
  return { ...a, detalle: a.presente ? a.detalle?.trim() || null : null }
}
export const patologicosParaGuardar = (p: Patologicos): Patologicos =>
  Object.fromEntries(Object.entries(p).map(([k, a]) => [k, limpiar(a)])) as Patologicos
export const noPatologicosParaGuardar = (p: NoPatologicos): NoPatologicos => {
  const limpio = Object.fromEntries(Object.entries(p).map(([k, a]) => [k, limpiar(a)])) as NoPatologicos
  if (!limpio.drogas.presente) limpio.drogas = { ...limpio.drogas, fecha_inicio: null, fecha_fin: null }
  return limpio
}

/** Preguntas con "Sí" y sin detalle: el detalle es lo que le sirve al médico. */
export function faltanDetalles(p: Patologicos, np: NoPatologicos, heredo: Heredofamiliar[]): string[] {
  const faltan = [
    ...PATOLOGICOS.filter(({ clave }) => p[clave].presente && !p[clave].detalle?.trim()).map((x) => x.etiqueta),
    ...NO_PATOLOGICOS.filter(({ clave }) => np[clave].presente && !np[clave].detalle?.trim()).map((x) => x.etiqueta),
    ...heredo.filter((h) => h.presente && !h.parentesco?.trim()).map((h) => `${h.enfermedad} (familiar)`),
  ]
  return faltan
}

// ---------- Componentes ----------
const aOpcion = (v: boolean | null | undefined) => (v == null ? null : v ? 'si' : 'no')

function SiNo({
  etiqueta,
  valor,
  onChange,
  tamano,
}: {
  etiqueta: string
  valor: boolean | null | undefined
  onChange: (v: boolean) => void
  tamano: Tamano
}) {
  return (
    <Segmented
      ariaLabel={etiqueta}
      tamano={tamano}
      value={aOpcion(valor)}
      onChange={(v) => onChange(v === 'si')}
      options={[
        { value: 'si', label: 'Sí' },
        { value: 'no', label: 'No' },
      ]}
    />
  )
}

/** Una pregunta: etiqueta y Sí/No en un renglón; si es Sí, el detalle debajo. */
export function PreguntaSiNo({
  etiqueta,
  presente,
  detalle,
  onPresente,
  onDetalle,
  ejemplo,
  ayuda,
  tamano = 'normal',
  invalido = false,
  children,
}: {
  etiqueta: string
  presente: boolean | null | undefined
  detalle: string | null | undefined
  onPresente: (v: boolean) => void
  onDetalle: (v: string) => void
  ejemplo?: string
  ayuda?: string
  tamano?: Tamano
  invalido?: boolean
  /** Campos extra cuando la respuesta es Sí (p. ej. fechas del uso de drogas). */
  children?: ReactNode
}) {
  return (
    <div className="border-b border-gris-100 py-3 last:border-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className={tamano === 'grande' ? 'text-base' : 'text-sm'}>{etiqueta}</span>
        <SiNo etiqueta={etiqueta} valor={presente} onChange={onPresente} tamano={tamano} />
      </div>
      {presente && (
        <>
          <Input
            aria-label={`${etiqueta}: detalle`}
            placeholder={ejemplo}
            maxLength={500}
            value={detalle ?? ''}
            onChange={(e) => onDetalle(e.target.value)}
            invalid={invalido}
            className={cn('mt-2', tamano === 'grande' && 'h-14 text-base')}
          />
          {ayuda && <p className={cn('mt-1 text-xs', invalido ? 'text-error' : 'text-gris-500')}>{ayuda}</p>}
          {children}
        </>
      )}
    </div>
  )
}

export function SeccionHeredofamiliares({
  valor,
  onChange,
  tamano = 'normal',
  marcarFaltantes = false,
}: {
  valor: Heredofamiliar[]
  onChange: (v: Heredofamiliar[]) => void
  tamano?: Tamano
  marcarFaltantes?: boolean
}) {
  const cambiar = (i: number, cambio: Partial<Heredofamiliar>) => onChange(valor.map((h, j) => (j === i ? { ...h, ...cambio } : h)))
  return (
    <div>
      {valor.map((h, i) => (
        <PreguntaSiNo
          key={h.enfermedad}
          etiqueta={h.enfermedad}
          presente={h.presente}
          detalle={h.parentesco}
          onPresente={(presente) => cambiar(i, { presente })}
          onDetalle={(parentesco) => cambiar(i, { parentesco })}
          ejemplo="¿Quién? Ej. madre, abuelo paterno"
          tamano={tamano}
          invalido={marcarFaltantes && !!h.presente && !h.parentesco?.trim()}
        />
      ))}
    </div>
  )
}

/** Alergias: viven en `pacientes.alergias` (encabezado del expediente), no en la historia. */
export interface RespuestaAlergias {
  presente: boolean | null
  detalle: string
}

export function SeccionPatologicos({
  valor,
  onChange,
  claves = PATOLOGICOS.map((p) => p.clave),
  alergias,
  onAlergias,
  tamano = 'normal',
  marcarFaltantes = false,
}: {
  valor: Patologicos
  onChange: (v: Patologicos) => void
  claves?: (keyof Patologicos)[]
  alergias?: RespuestaAlergias
  onAlergias?: (v: RespuestaAlergias) => void
  tamano?: Tamano
  marcarFaltantes?: boolean
}) {
  return (
    <div>
      {alergias && onAlergias && (
        <PreguntaSiNo
          etiqueta="Alergias"
          presente={alergias.presente}
          detalle={alergias.detalle}
          onPresente={(presente) => onAlergias({ ...alergias, presente })}
          onDetalle={(detalle) => onAlergias({ ...alergias, detalle })}
          ejemplo="Ej. penicilina, látex"
          ayuda="Se muestra en el encabezado del expediente."
          tamano={tamano}
          invalido={marcarFaltantes && !!alergias.presente && !alergias.detalle.trim()}
        />
      )}
      {PATOLOGICOS.filter((p) => claves.includes(p.clave)).map(({ clave, etiqueta, ejemplo }) => (
        <PreguntaSiNo
          key={clave}
          etiqueta={etiqueta}
          presente={valor[clave].presente}
          detalle={valor[clave].detalle}
          onPresente={(presente) => onChange({ ...valor, [clave]: { ...valor[clave], presente } })}
          onDetalle={(detalle) => onChange({ ...valor, [clave]: { ...valor[clave], detalle } })}
          ejemplo={ejemplo}
          tamano={tamano}
          invalido={marcarFaltantes && !!valor[clave].presente && !valor[clave].detalle?.trim()}
        />
      ))}
    </div>
  )
}

export function SeccionNoPatologicos({
  valor,
  onChange,
  claves = NO_PATOLOGICOS.map((p) => p.clave),
  tamano = 'normal',
  marcarFaltantes = false,
}: {
  valor: NoPatologicos
  onChange: (v: NoPatologicos) => void
  claves?: (keyof NoPatologicos)[]
  tamano?: Tamano
  marcarFaltantes?: boolean
}) {
  const drogasInvalidas = !!(valor.drogas.fecha_inicio && valor.drogas.fecha_fin && valor.drogas.fecha_fin < valor.drogas.fecha_inicio)
  return (
    <div>
      {NO_PATOLOGICOS.filter((p) => claves.includes(p.clave)).map(({ clave, etiqueta, ejemplo }) => (
        <PreguntaSiNo
          key={clave}
          etiqueta={etiqueta}
          presente={valor[clave].presente}
          detalle={valor[clave].detalle}
          onPresente={(presente) => onChange({ ...valor, [clave]: { ...valor[clave], presente } })}
          onDetalle={(detalle) => onChange({ ...valor, [clave]: { ...valor[clave], detalle } })}
          ejemplo={ejemplo}
          tamano={tamano}
          invalido={marcarFaltantes && !!valor[clave].presente && !valor[clave].detalle?.trim()}
        >
          {clave === 'drogas' && (
            <div className="mt-2 grid grid-cols-2 gap-3">
              <Field label="Desde">
                <Input
                  type="date"
                  className="font-mono"
                  value={valor.drogas.fecha_inicio ?? ''}
                  onChange={(e) => onChange({ ...valor, drogas: { ...valor.drogas, fecha_inicio: e.target.value || null } })}
                />
              </Field>
              <Field label="Hasta" ayuda={drogasInvalidas ? 'No puede ser antes de "Desde".' : 'Vacío si sigue.'}>
                <Input
                  type="date"
                  className="font-mono"
                  invalid={drogasInvalidas}
                  value={valor.drogas.fecha_fin ?? ''}
                  onChange={(e) => onChange({ ...valor, drogas: { ...valor.drogas, fecha_fin: e.target.value || null } })}
                />
              </Field>
            </div>
          )}
        </PreguntaSiNo>
      ))}
    </div>
  )
}

const CONTEOS: { clave: 'gestas' | 'partos' | 'cesareas' | 'abortos'; etiqueta: string }[] = [
  { clave: 'gestas', etiqueta: 'Gestas' },
  { clave: 'partos', etiqueta: 'Partos' },
  { clave: 'cesareas', etiqueta: 'Cesáreas' },
  { clave: 'abortos', etiqueta: 'Abortos' },
]

export function SeccionGineco({
  valor,
  onChange,
  completo = true,
  tamano = 'normal',
  hoy,
}: {
  valor: GinecoObstetricos
  onChange: (v: GinecoObstetricos) => void
  /** false en la tablet: solo FUM, embarazo y lactancia. */
  completo?: boolean
  tamano?: Tamano
  hoy: string
}) {
  const grande = tamano === 'grande' ? 'h-14 text-base' : undefined
  return (
    <div className="flex flex-col gap-4">
      {/* Se acomoda según el ancho: en la columna de la tablet no caben los tres en un renglón. */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-4">
        <Field label="Última menstruación">
          <Input
            type="date"
            max={hoy}
            className={cn('font-mono', grande)}
            value={valor.fum ?? ''}
            onChange={(e) => onChange({ ...valor, fum: e.target.value || null })}
          />
        </Field>
        <div>
          <p className="mb-1.5 text-sm font-semibold">Embarazo actual</p>
          <SiNo etiqueta="Embarazo actual" valor={valor.embarazo_actual} onChange={(v) => onChange({ ...valor, embarazo_actual: v })} tamano={tamano} />
        </div>
        <div>
          <p className="mb-1.5 text-sm font-semibold">Lactancia</p>
          <SiNo etiqueta="Lactancia" valor={valor.lactancia} onChange={(v) => onChange({ ...valor, lactancia: v })} tamano={tamano} />
        </div>
      </div>
      {completo && (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {CONTEOS.map(({ clave, etiqueta }) => (
              <Field key={clave} label={etiqueta}>
                <Input
                  inputMode="numeric"
                  className="font-mono"
                  value={valor[clave] ?? ''}
                  onChange={(e) => {
                    const t = e.target.value.replace(/\D/g, '')
                    onChange({ ...valor, [clave]: t === '' ? null : Math.min(30, Number(t)) })
                  }}
                />
              </Field>
            ))}
          </div>
          <Field label="Método anticonceptivo">
            <Input
              maxLength={150}
              value={valor.metodo_anticonceptivo ?? ''}
              onChange={(e) => onChange({ ...valor, metodo_anticonceptivo: e.target.value || null })}
            />
          </Field>
        </>
      )}
      <p className="text-xs text-gris-700">Embarazo y lactancia contraindican toxina y rellenos.</p>
    </div>
  )
}
