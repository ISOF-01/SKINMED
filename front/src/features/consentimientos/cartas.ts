import type { Tratamiento } from './tipos'

/**
 * Nombre con el que se guarda el tratamiento en el backend (ConsentimientoIn.tratamiento y
 * ProcedimientoIn.producto). Una sola lista para que la consulta encuentre su consentimiento.
 */
export const TRATAMIENTO: Record<Tratamiento, string> = {
  botox: 'Toxina botulínica',
  relleno: 'Ácido hialurónico',
  laser: 'Láser fraccionado',
  otro: 'Otro procedimiento',
}

/**
 * Textos DE EJEMPLO tomados del prototipo. El Dr. Alcaraz todavía no los aprueba:
 * no deben usarse con pacientes reales.
 */
export interface PlantillaCarta {
  titulo: string
  procedimiento: string
  secciones: { titulo: string; texto: string }[]
}

export const TEXTO_PENDIENTE = 'Texto pendiente de redactar y aprobar por el médico.'
const sinRedactar = (titulo: string, procedimiento: string): PlantillaCarta => ({
  titulo,
  procedimiento,
  secciones: ['Procedimiento', 'Beneficios esperados', 'Riesgos y molestias posibles', 'Alternativas', 'Cuidados después'].map(
    (s) => ({ titulo: s, texto: TEXTO_PENDIENTE }),
  ),
})

export const CARTAS: Record<Tratamiento, PlantillaCarta> = {
  botox: {
    titulo: 'Consentimiento informado · Toxina botulínica',
    procedimiento: 'Aplicación de toxina botulínica',
    secciones: [
      {
        titulo: 'Procedimiento',
        texto: 'Se aplicará toxina botulínica en la frente y el entrecejo para disminuir las líneas de expresión.',
      },
      {
        titulo: 'Beneficios esperados',
        texto: 'Las líneas se suavizan entre 3 y 14 días después; el efecto dura de 3 a 6 meses.',
      },
      {
        titulo: 'Riesgos y molestias posibles',
        texto: 'Dolor leve, enrojecimiento o moretón en el sitio de aplicación; en pocos casos, caída temporal del párpado.',
      },
      { titulo: 'Alternativas', texto: 'Rellenos, láser o no realizar el tratamiento.' },
      {
        titulo: 'Cuidados después',
        texto: 'No acostarse ni frotar la zona durante 4 horas y evitar ejercicio intenso ese día.',
      },
    ],
  },
  relleno: sinRedactar('Consentimiento informado · Ácido hialurónico', 'Aplicación de ácido hialurónico'),
  laser: sinRedactar('Consentimiento informado · Láser fraccionado', 'Láser fraccionado'),
  otro: sinRedactar('Consentimiento informado · Otro procedimiento', 'Otro procedimiento'),
}

export const AUTORIZACION_FOTOS = {
  titulo: 'Autorización de fotografías',
  encabezado: 'Autorización para tomar fotografías',
  proposito:
    'Las fotos son solo para su expediente clínico y para ver cómo avanza su tratamiento. No se publican ni se usan para publicidad.',
  zonas: ['Frente', 'Perfil derecho', 'Perfil izquierdo'],
  retiro: 'Puede retirar esta autorización cuando quiera; solo dígaselo al médico.',
  pregunta: '¿Autoriza que se tomen fotografías de la zona tratada?',
}

export const textoDeCarta = (c: PlantillaCarta) => c.secciones.map((s) => `${s.titulo}: ${s.texto}`).join('\n')

export const textoDeAutorizacion = () =>
  [
    AUTORIZACION_FOTOS.proposito,
    `Qué se fotografía: ${AUTORIZACION_FOTOS.zonas.join(', ').toLowerCase()}. ${AUTORIZACION_FOTOS.retiro}`,
  ].join('\n')
