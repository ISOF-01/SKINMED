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
import type { Antecedente, Familiar, GinecoObstetricos, Heredofamiliar, NoPatologicos, Patologicos } from '@/lib/esquemas'
import { cn } from '@/lib/utils'

type Tamano = 'normal' | 'grande'

// ---------- Catálogos (en el orden de la historia clínica en papel) ----------
/** Renglones de "Antecedentes Familiares y Hereditarios". */
export const ENFERMEDADES_HEREDO = [
  'Diabetes',
  'Hipertensión arterial',
  'Cardiopatías',
  'Neoplasias',
  'Epilepsia',
  'Malformaciones',
  'SIDA',
  'Enfermedades renales',
  'Hepatitis',
  'Artritis',
  'Otra',
  'Aparentemente sano',
]

/** Columnas del papel: línea materna, línea paterna y hermanos. */
export const FAMILIARES: { clave: Familiar; etiqueta: string; linea: 'materna' | 'paterna' | 'hermanos' }[] = [
  { clave: 'madre', etiqueta: 'Madre', linea: 'materna' },
  { clave: 'abuela_materna', etiqueta: 'Abuela', linea: 'materna' },
  { clave: 'abuelo_materno', etiqueta: 'Abuelo', linea: 'materna' },
  { clave: 'otros_maternos', etiqueta: 'Otros', linea: 'materna' },
  { clave: 'padre', etiqueta: 'Padre', linea: 'paterna' },
  { clave: 'abuela_paterna', etiqueta: 'Abuela', linea: 'paterna' },
  { clave: 'abuelo_paterno', etiqueta: 'Abuelo', linea: 'paterna' },
  { clave: 'otros_paternos', etiqueta: 'Otros', linea: 'paterna' },
  { clave: 'hermanos', etiqueta: 'Hermanos', linea: 'hermanos' },
]
const NOMBRES_FAMILIAR: Record<Familiar, string> = {
  madre: 'Madre',
  abuela_materna: 'Abuela materna',
  abuelo_materno: 'Abuelo materno',
  otros_maternos: 'Otros (línea materna)',
  padre: 'Padre',
  abuela_paterna: 'Abuela paterna',
  abuelo_paterno: 'Abuelo paterno',
  otros_paternos: 'Otros (línea paterna)',
  hermanos: 'Hermanos',
}
/** Nombre completo para lectores de pantalla y resúmenes ("Abuela materna"). */
export const nombreFamiliar = (f: Familiar) => NOMBRES_FAMILIAR[f]

/**
 * "Antecedentes Personales & Patológicos" del papel; `detalle` es su columna "Fechas".
 * `obligatorio`: con Sí hay que escribir el detalle (lo necesita el médico para tratar).
 * `papel: false`: no viene en el papel (importa en estética); se ve en pantalla pero no en el PDF.
 */
export const PATOLOGICOS: { clave: keyof Patologicos; etiqueta: string; ejemplo: string; obligatorio?: boolean; papel?: false }[] = [
  { clave: 'varicela', etiqueta: 'Varicela', ejemplo: 'Fecha' },
  { clave: 'rubeola', etiqueta: 'Rubéola', ejemplo: 'Fecha' },
  { clave: 'sarampion', etiqueta: 'Sarampión', ejemplo: 'Fecha' },
  { clave: 'parotiditis', etiqueta: 'Parotiditis', ejemplo: 'Fecha' },
  { clave: 'tosferina', etiqueta: 'Tosferina', ejemplo: 'Fecha' },
  { clave: 'escarlatina', etiqueta: 'Escarlatina', ejemplo: 'Fecha' },
  { clave: 'parasitosis', etiqueta: 'Parasitosis', ejemplo: 'Fecha' },
  { clave: 'hepatitis', etiqueta: 'Hepatitis', ejemplo: 'Tipo y fecha' },
  { clave: 'sida', etiqueta: 'SIDA', ejemplo: 'Fecha' },
  { clave: 'asma', etiqueta: 'Asma', ejemplo: 'Desde cuándo' },
  { clave: 'disfunciones_endocrinas', etiqueta: 'Disfunciones endocrinas', ejemplo: 'Ej. hipotiroidismo, 2018' },
  { clave: 'hipertension', etiqueta: 'Hipertensión', ejemplo: 'Desde cuándo' },
  { clave: 'cancer', etiqueta: 'Cáncer', ejemplo: 'Tipo y fecha' },
  { clave: 'ets', etiqueta: 'Enf. de transmisión sexual', ejemplo: 'Fecha' },
  { clave: 'epilepsia', etiqueta: 'Epilepsia', ejemplo: 'Desde cuándo' },
  { clave: 'amigdalitis', etiqueta: 'Amigdalitis', ejemplo: 'Fecha' },
  { clave: 'tuberculosis', etiqueta: 'Tuberculosis', ejemplo: 'Fecha' },
  { clave: 'fiebre_reumatica', etiqueta: 'Fiebre reumática', ejemplo: 'Fecha' },
  { clave: 'diabetes', etiqueta: 'Diabetes', ejemplo: 'Tipo y desde cuándo' },
  { clave: 'cardiovasculares', etiqueta: 'Enf. cardiovasculares', ejemplo: 'Cuál y fecha' },
  { clave: 'artritis', etiqueta: 'Artritis', ejemplo: 'Desde cuándo' },
  { clave: 'traumatismos', etiqueta: 'Traumatismos con secuelas', ejemplo: 'Cuál y fecha', obligatorio: true },
  { clave: 'cirugias', etiqueta: 'Intervención quirúrgica', ejemplo: 'Ej. rinoplastia, 2019', obligatorio: true },
  { clave: 'transfusiones', etiqueta: 'Transfusión sanguínea', ejemplo: 'Fecha', obligatorio: true },
  { clave: 'hospitalizaciones', etiqueta: 'Hospitalizaciones', ejemplo: 'Motivo y año', obligatorio: true, papel: false },
  { clave: 'medicamentos_actuales', etiqueta: 'Medicamentos actuales', ejemplo: 'Nombre y dosis', obligatorio: true, papel: false },
  { clave: 'queloides', etiqueta: 'Queloides o mala cicatrización', ejemplo: 'Dónde', obligatorio: true, papel: false },
]

export const NO_PATOLOGICOS: { clave: keyof NoPatologicos; etiqueta: string; ejemplo: string; obligatorio?: boolean }[] = [
  { clave: 'alcoholismo', etiqueta: 'Alcohol', ejemplo: 'Ej. social, 1 a 2 veces al mes', obligatorio: true },
  { clave: 'tabaquismo', etiqueta: 'Tabaquismo', ejemplo: 'Cigarros al día y desde cuándo', obligatorio: true },
  { clave: 'drogas', etiqueta: 'Uso de drogas', ejemplo: 'Cuál', obligatorio: true },
  { clave: 'otros', etiqueta: 'Otros', ejemplo: 'Especifique', obligatorio: true },
  { clave: 'actividad_fisica', etiqueta: 'Actividad física', ejemplo: 'Ej. 3 veces por semana' },
  { clave: 'exposicion_solar', etiqueta: 'Exposición solar frecuente', ejemplo: 'Ej. trabajo al aire libre, sin protector' },
]

/** Lo que el paciente contesta en la tablet; el médico completa el resto en la historia clínica. */
export const PATOLOGICOS_PACIENTE: (keyof Patologicos)[] = PATOLOGICOS.filter((p) => p.clave !== 'hospitalizaciones').map((p) => p.clave)
export const NO_PATOLOGICOS_PACIENTE: (keyof NoPatologicos)[] = ['alcoholismo', 'tabaquismo', 'drogas', 'otros', 'exposicion_solar']

// ---------- Valores completos a partir de lo guardado ----------
/** Los renglones del papel primero (en su orden) y después las que se hayan guardado aparte. */
export function heredoDe(lista: Heredofamiliar[] | null | undefined): Heredofamiliar[] {
  const guardadas = lista ?? []
  const clave = (s: string) => s.trim().toLowerCase()
  const catalogo = ENFERMEDADES_HEREDO.map(
    (enfermedad) =>
      guardadas.find((h) => clave(h.enfermedad) === clave(enfermedad)) ?? { enfermedad, presente: null, familiares: [], parentesco: null },
  )
  const otras = guardadas.filter((h) => !ENFERMEDADES_HEREDO.some((e) => clave(e) === clave(h.enfermedad)))
  return [...catalogo, ...otras].map((h) => ({ ...h, familiares: h.familiares ?? [] }))
}

/**
 * Como en el papel: una casilla marcada = la tiene ese familiar. Se guardan los renglones con alguna casilla
 * o con detalle escrito (los de registros anteriores sin casillas conservan su Sí y su texto).
 */
export const heredoParaGuardar = (lista: Heredofamiliar[]): Heredofamiliar[] =>
  lista
    .map((h) => ({ ...h, parentesco: h.parentesco?.trim() || null }))
    .filter((h) => h.familiares.length > 0 || h.parentesco)
    .map((h) => ({ ...h, presente: h.familiares.length > 0 ? true : (h.presente ?? null) }))

const vacio = (): Antecedente => ({ presente: null, detalle: null })

export const patologicosDe = (p: Patologicos | null | undefined): Patologicos =>
  Object.fromEntries(PATOLOGICOS.map(({ clave }) => [clave, p?.[clave] ?? vacio()])) as Patologicos

export const noPatologicosDe = (p: NoPatologicos | null | undefined): NoPatologicos => ({
  tabaquismo: p?.tabaquismo ?? vacio(),
  alcoholismo: p?.alcoholismo ?? vacio(),
  drogas: p?.drogas ?? { ...vacio(), fecha_inicio: null, fecha_fin: null },
  actividad_fisica: p?.actividad_fisica ?? vacio(),
  exposicion_solar: p?.exposicion_solar ?? vacio(),
  otros: p?.otros ?? vacio(),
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

/**
 * Preguntas con "Sí" cuyo detalle hace falta (el que necesita el médico para tratar) y la enfermedad de
 * "Otra" en heredofamiliares. Las enfermedades de la infancia no lo exigen: muchas veces no se recuerda la fecha.
 */
export function faltanDetalles(p: Patologicos, np: NoPatologicos, heredo: Heredofamiliar[], claves?: (keyof Patologicos)[]): string[] {
  return [
    ...PATOLOGICOS.filter(({ clave, obligatorio }) => obligatorio && (!claves || claves.includes(clave)) && p[clave].presente && !p[clave].detalle?.trim()).map(
      (x) => x.etiqueta,
    ),
    ...NO_PATOLOGICOS.filter(({ clave, obligatorio }) => obligatorio && np[clave].presente && !np[clave].detalle?.trim()).map((x) => x.etiqueta),
    ...heredo.filter((h) => h.enfermedad === 'Otra' && h.familiares.length > 0 && !h.parentesco?.trim()).map(() => 'Otra enfermedad familiar (¿cuál?)'),
  ]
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

/**
 * Tabla del papel: una enfermedad por renglón y una casilla por familiar (línea materna, paterna y hermanos).
 * "Otra" pide cuál; los renglones guardados con texto (registros anteriores) muestran su detalle.
 */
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
  const alternar = (i: number, f: Familiar) => {
    const actuales = valor[i].familiares
    const familiares = actuales.includes(f) ? actuales.filter((x) => x !== f) : [...actuales, f]
    // Orden fijo (el de las columnas) para que el guardado no cambie por el orden de los clics.
    cambiar(i, { familiares: FAMILIARES.map((x) => x.clave).filter((x) => familiares.includes(x)), presente: familiares.length > 0 ? true : null })
  }
  const celda = tamano === 'grande' ? 'size-12' : 'size-11'
  const separador = (k: number) => (k === 4 || k === 8 ? 'border-l-2 border-gris-300' : '')
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full border-collapse">
        <thead>
          <tr className="text-xs font-semibold text-gris-500">
            <th rowSpan={2} className="text-left align-bottom font-semibold">
              <span className="sr-only">Enfermedad</span>
            </th>
            <th colSpan={4} className="pb-1 text-center">Línea materna</th>
            <th colSpan={4} className="border-l-2 border-gris-300 pb-1 text-center">Línea paterna</th>
            <th rowSpan={2} className="border-l-2 border-gris-300 px-1 align-bottom text-center">Herm.<span className="sr-only">anos</span></th>
          </tr>
          <tr className="border-b border-gris-300 text-xs text-gris-500">
            {FAMILIARES.slice(0, 8).map((f, k) => (
              <th key={f.clave} className={cn('px-1 pb-1 text-center font-medium', separador(k))}>
                {f.etiqueta}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {valor.map((h, i) => {
            const conDetalle = h.enfermedad === 'Otra' ? h.familiares.length > 0 || !!h.parentesco : !!h.parentesco
            const faltaCual = marcarFaltantes && h.enfermedad === 'Otra' && h.familiares.length > 0 && !h.parentesco?.trim()
            return (
              <tr key={h.enfermedad} className="border-b border-gris-100 last:border-0">
                <th scope="row" className={cn('py-1 pr-3 text-left font-normal', tamano === 'grande' ? 'text-base' : 'text-sm')}>
                  {h.enfermedad}
                  {conDetalle && (
                    <Input
                      aria-label={h.enfermedad === 'Otra' ? 'Otra enfermedad: ¿cuál?' : `${h.enfermedad}: detalle`}
                      placeholder={h.enfermedad === 'Otra' ? '¿Cuál?' : 'Detalle'}
                      maxLength={200}
                      value={h.parentesco ?? ''}
                      invalid={faltaCual}
                      onChange={(e) => cambiar(i, { parentesco: e.target.value })}
                      className={cn('mb-1 mt-1 w-full min-w-28', tamano === 'grande' && 'h-12 text-base')}
                    />
                  )}
                </th>
                {FAMILIARES.map((f, k) => (
                  <td key={f.clave} className={cn('p-0 text-center', separador(k))}>
                    <label className={cn('mx-auto flex items-center justify-center rounded-md hover:bg-azul-50', celda)}>
                      <input
                        type="checkbox"
                        aria-label={`${h.enfermedad}: ${nombreFamiliar(f.clave)}`}
                        className={cn('accent-azul-600', tamano === 'grande' ? 'size-6' : 'size-5')}
                        checked={h.familiares.includes(f.clave)}
                        onChange={() => alternar(i, f.clave)}
                      />
                    </label>
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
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
  className,
}: {
  valor: Patologicos
  onChange: (v: Patologicos) => void
  claves?: (keyof Patologicos)[]
  alergias?: RespuestaAlergias
  onAlergias?: (v: RespuestaAlergias) => void
  tamano?: Tamano
  marcarFaltantes?: boolean
  /** Contenedor de las preguntas (p. ej. dos columnas). */
  className?: string
}) {
  return (
    <div className={className}>
      {alergias && onAlergias && (
        <PreguntaSiNo
          etiqueta="Alergias"
          presente={alergias.presente}
          detalle={alergias.detalle}
          onPresente={(presente) => onAlergias({ ...alergias, presente })}
          onDetalle={(detalle) => onAlergias({ ...alergias, detalle })}
          ejemplo="Ej. penicilina, látex"
          ayuda={tamano === 'grande' ? undefined : 'Se muestra en el encabezado del expediente.'}
          tamano={tamano}
          invalido={marcarFaltantes && !!alergias.presente && !alergias.detalle.trim()}
        />
      )}
      {PATOLOGICOS.filter((p) => claves.includes(p.clave)).map(({ clave, etiqueta, ejemplo, obligatorio }) => (
        <PreguntaSiNo
          key={clave}
          etiqueta={etiqueta}
          presente={valor[clave].presente}
          detalle={valor[clave].detalle}
          onPresente={(presente) => onChange({ ...valor, [clave]: { ...valor[clave], presente } })}
          onDetalle={(detalle) => onChange({ ...valor, [clave]: { ...valor[clave], detalle } })}
          ejemplo={ejemplo}
          tamano={tamano}
          invalido={marcarFaltantes && !!obligatorio && !!valor[clave].presente && !valor[clave].detalle?.trim()}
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
      {NO_PATOLOGICOS.filter((p) => claves.includes(p.clave)).map(({ clave, etiqueta, ejemplo, obligatorio }) => (
        <PreguntaSiNo
          key={clave}
          etiqueta={etiqueta}
          presente={valor[clave].presente}
          detalle={valor[clave].detalle}
          onPresente={(presente) => onChange({ ...valor, [clave]: { ...valor[clave], presente } })}
          onDetalle={(detalle) => onChange({ ...valor, [clave]: { ...valor[clave], detalle } })}
          ejemplo={ejemplo}
          tamano={tamano}
          invalido={marcarFaltantes && !!obligatorio && !!valor[clave].presente && !valor[clave].detalle?.trim()}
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
