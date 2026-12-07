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

/** Carta de cada procedimiento: el texto es el mismo (carta del consultorio), cambia el tratamiento. */
export interface PlantillaCarta {
  titulo: string
  procedimiento: string
}

export const CARTAS: Record<Tratamiento, PlantillaCarta> = {
  botox: { titulo: 'Consentimiento informado · Toxina botulínica', procedimiento: 'Aplicación de toxina botulínica' },
  relleno: { titulo: 'Consentimiento informado · Ácido hialurónico', procedimiento: 'Aplicación de ácido hialurónico' },
  laser: { titulo: 'Consentimiento informado · Láser fraccionado', procedimiento: 'Láser fraccionado' },
  otro: { titulo: 'Consentimiento informado · Otro procedimiento', procedimiento: 'Otro procedimiento' },
}

/** Datos con los que se llenan los espacios en blanco de la carta en papel. */
export interface DatosCarta {
  paciente: string
  medico: string
  cedula: string | null
  tratamiento: string
}

export const ENCABEZADO_CARTA = {
  titulo: 'Carta de Consentimiento Informado atención y procedimientos médicos',
  subtitulo: 'Autorización Procedimiento',
}

/**
 * Texto de la carta del consultorio ("solo consentimiento informado-imprimir.docx"), con los espacios
 * en blanco llenos y dos erratas corregidas y aprobadas: "estás" → "éstas" y "He tenido hacer" →
 * "He tenido oportunidad de hacer". No cambiar sin la aprobación del Dr. Alcaraz.
 */
/** El espacio "al C. ____" de la carta en papel: si el nombre ya trae su título, no se repite ("al C. Dr."). */
function alMedico(nombre: string): string {
  if (/^dra\.?\s/i.test(nombre)) return `a la ${nombre}`
  if (/^dr\.?\s/i.test(nombre)) return `al ${nombre}`
  return `al C. ${nombre}`
}

export function parrafosDeCarta(d: DatosCarta): string[] {
  return [
    'La Ley General de Salud en su reglamento en materia de prestación de servicios de atención médica, en los artículos 80 y 81, requiere que el médico solicite a su paciente consentimiento por escrito de la cirugía y/o procedimiento al que será sometido.',
    `Yo ${d.paciente}, por mi derecho autorizo ${alMedico(d.medico)} a realizar el (los) tratamientos: ${d.tratamiento}.`,
    'El o los tratamientos me han sido completamente explicados, así como los alcances diagnósticos y pronósticos terapéuticos. Estoy enterado (a) de los métodos alternativos, sus ventajas y desventajas de cada uno de ellos. He sido además advertido, que aunque se esperan resultados fruto de la preparación profesional del médico, la posibilidad y naturaleza de las probables complicaciones no pueden ser anticipadas y por lo tanto no puede haber una garantía de que éstas no se presentarán, ya que todos los organismos reaccionan de manera diferente.',
    'He tenido oportunidad de hacer preguntas referentes al tratamiento que me han de practicar y estas me han sido contestadas a mi entera satisfacción, por lo que no me queda duda al respecto, se ha valorado el riesgo-beneficio del tratamiento y deseo someterme a ellos de forma voluntaria.',
    'También estoy enterado de los riesgos inherentes a todo procedimiento de este tipo de tratamiento(s) que aunque poco frecuente puede presentarse como: edema, infecciones, reacciones alérgicas, cicatrices, granuloma, manchas, entre otras. Por lo anterior libero de toda responsabilidad que se presente por causa de la naturaleza del tratamiento, certifico que he leído y entendido muy claramente la explicación sobre el tratamiento y la responsabilidad que yo tengo para el éxito de este y las precauciones que debo tener, mi firma certifica mi aprobación para realizarlo.',
    `Médico: ${d.medico}${d.cedula ? ` · Céd. Prof. ${d.cedula}` : ''}`,
  ]
}

export const AUTORIZACION_FOTOS = {
  titulo: 'Autorización de fotografías',
  encabezado: 'Autorización para tomar fotografías',
  proposito:
    'Las fotos son solo para tu expediente clínico y para ver cómo avanza tu tratamiento. No se publican ni se usan para publicidad.',
  zonas: ['Frente', 'Perfil derecho', 'Perfil izquierdo'],
  retiro: 'Puedes retirar esta autorización cuando quieras; solo díselo al médico.',
  pregunta: '¿Autorizas que se tomen fotografías de la zona tratada?',
}

/** Texto completo que se guarda en el backend (ConsentimientoIn.texto_carta), igual al que leyó el paciente. */
export const textoDeCarta = (d: DatosCarta) =>
  [ENCABEZADO_CARTA.titulo, ENCABEZADO_CARTA.subtitulo, ...parrafosDeCarta(d)].join('\n')

export const textoDeAutorizacion = () =>
  [
    AUTORIZACION_FOTOS.proposito,
    `Qué se fotografía: ${AUTORIZACION_FOTOS.zonas.join(', ').toLowerCase()}. ${AUTORIZACION_FOTOS.retiro}`,
  ].join('\n')
