/**
 * Aviso de privacidad integral que el paciente lee y acepta en el paso 3 de la ficha (modo captura).
 *
 * Pendiente de revisión del Dr. Alcaraz y de su asesor legal (LFPDPPP publicada en el DOF el 20 de marzo
 * de 2025). Los datos del responsable salen de la carta de consentimiento y la historia clínica en papel.
 * El domicilio, correo y teléfono del consultorio no venían en ningún documento: en vez de inventarlos, el
 * aviso dirige los trámites al consultorio en persona. Si el consultorio los da, agrégalos en CONSULTORIO.
 *
 * El texto completo se guarda dentro de la firma de la ficha (consentimiento tipo 'ficha'): así queda
 * constancia de qué versión aceptó cada paciente. Si cambia el texto, sube VERSION_AVISO.
 */

export const VERSION_AVISO = 'Última actualización: 6 de diciembre de 2026'

/** Datos del responsable, tal como vienen en la carta de consentimiento en papel. */
export const CONSULTORIO = {
  responsable: 'Dr. Zaulo Emmanuel Alcaraz Hernández',
  cedulas: '5833903 y 12986346',
  nombreComercial: 'SKINMED',
  ciudad: 'Los Mochis, Sinaloa',
}

export interface SeccionAviso {
  titulo: string
  parrafos: string[]
}

export const TITULO_AVISO = 'Aviso de privacidad integral'

export function seccionesDelAviso(c = CONSULTORIO): SeccionAviso[] {
  return [
    {
      titulo: '1. Quién es responsable de tus datos',
      parrafos: [
        `El ${c.responsable}, médico con cédulas profesionales ${c.cedulas}, que atiende con el nombre comercial ${c.nombreComercial} en su consultorio de ${c.ciudad}, es el responsable del uso y protección de tus datos personales, de acuerdo con la Ley Federal de Protección de Datos Personales en Posesión de los Particulares.`,
        'Para cualquier asunto sobre tus datos puedes acudir al consultorio donde recibes tu atención o comentarlo directamente con el doctor en tu consulta.',
      ],
    },
    {
      titulo: '2. Qué datos usamos',
      parrafos: [
        'Datos de identificación y contacto: nombre, apellidos, fecha y lugar de nacimiento, sexo, estado civil, escolaridad, ocupación, domicilio, entidad, teléfono, correo electrónico, el nombre y teléfono de tu contacto de emergencia, y tu firma.',
        'Datos personales sensibles (de salud): antecedentes heredofamiliares, personales patológicos, no patológicos y gineco-obstétricos; alergias; grupo sanguíneo; exploración física, signos vitales, diagnóstico y tratamientos; notas de cada consulta y procedimientos aplicados; y fotografías clínicas de la zona tratada.',
        'No te pedimos datos financieros ni patrimoniales.',
      ],
    },
    {
      titulo: '3. Para qué los usamos',
      parrafos: [
        'Usamos tus datos solo para lo necesario para atenderte: (a) valorar tu caso, darte diagnóstico, tratamiento y seguimiento; (b) integrar y conservar tu expediente clínico, como lo exige la NOM-004-SSA3-2012; (c) documentar tus cartas de consentimiento informado; (d) tomar fotografías clínicas para comparar tu evolución, solo si las autorizas por separado; (e) agendar tus citas y enviarte recordatorios por correo electrónico o teléfono; y (f) cumplir las obligaciones que nos imponen las leyes sanitarias.',
        'No usamos tus datos para publicidad ni mercadotecnia, y tus fotografías no se publican. Si algún día quisiéramos usarlos para otra cosa, te pediríamos antes tu consentimiento.',
      ],
    },
    {
      titulo: '4. Tu consentimiento',
      parrafos: [
        'Como tus datos de salud son sensibles, la ley pide tu consentimiento expreso y por escrito. Lo das al marcar la casilla de aceptación y firmar en esta tablet. La autorización para tomar fotografías clínicas se firma aparte y puedes negarla sin que eso afecte tu atención.',
      ],
    },
    {
      titulo: '5. Con quién los compartimos',
      parrafos: [
        'No vendemos ni rentamos tus datos. Para guardar tu expediente y enviar recordatorios usamos proveedores de servicios tecnológicos (almacenamiento de datos y archivos, y correo electrónico) que solo pueden usarlos para darnos ese servicio y deben mantenerlos confidenciales.',
        'Solo compartiremos tus datos sin pedirte permiso en los casos que permite la ley, por ejemplo: con otros profesionales de la salud cuando sea necesario para tu diagnóstico o tratamiento, o cuando lo ordene una autoridad sanitaria o judicial competente.',
      ],
    },
    {
      titulo: '6. Cuánto tiempo los guardamos y cómo los protegemos',
      parrafos: [
        'Conservamos tu expediente clínico al menos cinco años desde tu última atención, como lo pide la NOM-004-SSA3-2012. Después, tus datos se bloquean y se suprimen.',
        'Solo el médico y el personal autorizado, cada uno con su propia contraseña, pueden ver tu expediente. El sistema registra quién consulta o modifica cada dato, y las fotografías y firmas se guardan en un almacenamiento privado.',
      ],
    },
    {
      titulo: '7. Tus derechos (ARCO) y cómo retirar tu consentimiento',
      parrafos: [
        'Tienes derecho a conocer qué datos tenemos y cómo los usamos (Acceso), a pedir que se corrijan si están mal o incompletos (Rectificación), a pedir que se eliminen (Cancelación) y a oponerte a un uso específico (Oposición). También puedes retirar tu consentimiento.',
        `Para hacerlo, entrega en el consultorio una solicitud por escrito dirigida al ${c.responsable}, con tu nombre, una copia de tu identificación oficial (o la de tu representante legal), qué derecho quieres ejercer y sobre qué datos, y cómo quieres recibir la respuesta. Te responderemos en un plazo máximo de 20 días hábiles.`,
        'Ten en cuenta que no podemos eliminar tu expediente clínico antes del plazo que exige la norma sanitaria, y que si retiras tu consentimiento para el uso de tus datos de salud, es posible que no podamos seguir atendiéndote.',
      ],
    },
    {
      titulo: '8. Cambios a este aviso',
      parrafos: [
        'Si este aviso cambia, te lo daremos a conocer en el consultorio y en esta tablet la siguiente vez que llenes o actualices tu ficha.',
        'Si consideras que tus derechos no fueron respetados, puedes acudir a la Secretaría Anticorrupción y Buen Gobierno, autoridad encargada de la protección de datos personales.',
        `Versión: ${VERSION_AVISO}.`,
      ],
    },
  ]
}

/** Frase de la casilla de aceptación; se guarda igual en el texto firmado. */
export const ACEPTACION_AVISO =
  'Leí el aviso de privacidad y doy mi consentimiento expreso para que mis datos personales, incluidos mis datos de salud, se usen para las finalidades descritas.'

/** El aviso completo en texto plano (un párrafo por renglón), para guardarlo con la firma. */
export function avisoEnTexto(): string {
  return [
    `${TITULO_AVISO} (${VERSION_AVISO})`,
    ...seccionesDelAviso().flatMap((s) => [s.titulo, ...s.parrafos]),
  ].join('\n')
}
