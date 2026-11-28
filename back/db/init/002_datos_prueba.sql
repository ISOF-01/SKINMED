-- Datos de prueba. Corre después de 001_esquema.sql.
-- shortcut: password_hash es un marcador; cambiarlo por un hash real cuando el módulo auth elija el algoritmo (bcrypt/argon2).

INSERT INTO usuarios.usuario (nombre, correo, password_hash, cedula_profesional) VALUES
  ('Dr. Zaulo Emmanuel Alcaraz Hernandez', 'zaulo.alcaraz@skinmed.test', 'PENDIENTE_HASH', '12345678'),
  ('Dra. Laura Méndez Ruiz',               'laura.mendez@skinmed.test',  'PENDIENTE_HASH', '87654321');

INSERT INTO pacientes.paciente (nombre, apellidos, fecha_nacimiento, sexo, telefono, correo, domicilio, ocupacion, alergias) VALUES
  ('María',    'López García',    '1988-03-14', 'F', '6671234567', 'maria.lopez@mail.test',  'Col. Centro, Culiacán',        'Contadora',   'Penicilina'),
  ('José',     'Ramírez Soto',    '1975-11-02', 'M', '6677654321', 'jose.ramirez@mail.test', 'Col. Las Quintas, Culiacán',   'Ingeniero',   NULL),
  ('Ana',      'Torres Medina',   '1992-07-21', 'F', '6679876543', NULL,                     'Col. Chapultepec, Culiacán',   'Diseñadora',  'Lidocaína'),
  ('Fernanda', 'Castro Valdez',   '2000-01-30', 'F', '6671112233', 'fer.castro@mail.test',   'Col. Tierra Blanca, Culiacán', 'Estudiante',  NULL),
  ('Roberto',  'Gutiérrez Félix', '1968-09-09', 'M', '6674445566', NULL,                     'Col. Guadalupe, Culiacán',     'Comerciante', 'Látex');

INSERT INTO expediente.historia_clinica (paciente_id, medico_id, antecedentes_heredofamiliares, antecedentes_patologicos,
    antecedentes_no_patologicos, antecedentes_gineco_obstetricos, padecimiento_actual, peso_kg, talla_cm,
    presion_arterial, frecuencia_cardiaca, frecuencia_respiratoria, temperatura_c, exploracion_fisica,
    diagnostico, plan_tratamiento, pronostico) VALUES
  (1, 1, 'Madre con diabetes tipo 2', 'Ninguno', 'No fuma, ejercicio 3 veces por semana', 'G1 P1', 'Líneas de expresión en frente',
      62.5, 165.0, '110/70', 72, 16, 36.5, 'Arrugas dinámicas frontales moderadas', 'Arrugas dinámicas frontales', 'Toxina botulínica', 'Bueno'),
  (2, 1, 'Padre hipertenso', 'Hipertensión controlada', 'Fuma ocasionalmente', NULL, 'Manchas en pómulos',
      80.0, 175.0, '125/80', 78, 17, 36.7, 'Hiperpigmentación malar bilateral', 'Melasma', 'Peeling químico', 'Reservado'),
  (3, 2, 'Sin antecedentes', 'Ninguno', 'No fuma', 'G0', 'Pérdida de volumen en labios',
      55.0, 160.0, '100/65', 70, 15, 36.4, 'Labios con volumen disminuido', 'Hipotrofia labial', 'Ácido hialurónico', 'Bueno');

INSERT INTO expediente.nota_evolucion (paciente_id, medico_id, fecha, evolucion, presion_arterial, frecuencia_cardiaca, diagnostico, plan, corrige_nota_id) VALUES
  (1, 1, now() - interval '30 days', 'Primera aplicación sin complicaciones',           '110/70', 72,   'Arrugas dinámicas frontales', 'Revaloración en 15 días', NULL),
  (2, 1, now() - interval '20 days', 'Primera sesión de peeling, eritema leve',         '125/80', 78,   'Melasma', 'Protector solar, revaloración en 30 días', NULL),
  (3, 2, now() - interval '10 days', 'Aplicación de 1 ml en labio superior',            '100/65', 70,   'Hipotrofia labial', 'Revaloración en 15 días', NULL),
  (3, 2, now() - interval '9 days',  'Corrección: fue 1 ml repartido en ambos labios',  NULL,     NULL, 'Hipotrofia labial', 'Revaloración en 15 días', 3),
  (1, 1, now() - interval '15 days', 'Revaloración: buen resultado, retoque mínimo',    '112/72', 70,   'Arrugas dinámicas frontales', 'Siguiente aplicación en 4 meses', NULL);

INSERT INTO consultas.consulta (paciente_id, medico_id, nota_id, fecha, motivo) VALUES
  (1, 1, 1, now() - interval '30 days', 'Líneas de expresión'),
  (2, 1, 2, now() - interval '20 days', 'Manchas en pómulos'),
  (3, 2, 3, now() - interval '10 days', 'Volumen de labios'),
  (1, 1, 5, now() - interval '15 days', 'Revaloración');

INSERT INTO consultas.procedimiento (consulta_id, zona, producto, cantidad, unidad, observaciones) VALUES
  (1, 'Frente',         'Toxina botulínica tipo A', 20, 'U',          NULL),
  (1, 'Entrecejo',      'Toxina botulínica tipo A', 15, 'U',          NULL),
  (2, 'Pómulos',        'Ácido glicólico al 30 por ciento', 1, 'aplicación', 'Tiempo de exposición 3 min'),
  (3, 'Labio superior', 'Ácido hialurónico',        1,  'ml',         NULL),
  (4, 'Frente',         'Toxina botulínica tipo A', 4,  'U',          'Retoque');

INSERT INTO captura.sesion_captura (paciente_id, medico_id, iniciada_en, finalizada_en) VALUES
  (1, 1, now() - interval '30 days' - interval '20 minutes', now() - interval '30 days'),
  (4, 2, now() - interval '1 day' - interval '15 minutes',   now() - interval '1 day');

INSERT INTO consentimientos.consentimiento (paciente_id, medico_id, tipo, tratamiento, texto_carta, firma_ruta, fecha_firma) VALUES
  (1, 1, 'fotografia',  NULL,                'Autorizo la toma de fotografías con fines exclusivamente clínicos, no publicitarios.', 'firmas/1/fotografia.png', now() - interval '30 days'),
  (1, 1, 'tratamiento', 'Toxina botulínica', 'Declaro haber sido informado de los riesgos y beneficios de la aplicación de toxina botulínica.', 'firmas/1/toxina.png', now() - interval '30 days'),
  (2, 1, 'tratamiento', 'Peeling químico',   'Declaro haber sido informado de los riesgos y beneficios del peeling químico.', 'firmas/2/peeling.png', now() - interval '20 days'),
  (3, 2, 'fotografia',  NULL,                'Autorizo la toma de fotografías con fines exclusivamente clínicos, no publicitarios.', 'firmas/3/fotografia.png', now() - interval '10 days'),
  (3, 2, 'tratamiento', 'Ácido hialurónico', 'Declaro haber sido informado de los riesgos y beneficios de la aplicación de ácido hialurónico.', 'firmas/3/hialuronico.png', now() - interval '10 days');

-- Paciente 1: antes (día -30) y después (día -15) para la pantalla de comparación
INSERT INTO fotos.sesion_foto (paciente_id, medico_id, consulta_id, fecha) VALUES
  (1, 1, 1, now() - interval '30 days'),
  (1, 1, 4, now() - interval '15 days'),
  (3, 2, 3, now() - interval '10 days');

INSERT INTO fotos.fotografia (sesion_id, angulo, ruta_archivo) VALUES
  (1, 'frente',           'fotos/1/1/frente.jpg'),
  (1, 'perfil_derecho',   'fotos/1/1/perfil_derecho.jpg'),
  (1, 'perfil_izquierdo', 'fotos/1/1/perfil_izquierdo.jpg'),
  (2, 'frente',           'fotos/1/2/frente.jpg'),
  (2, 'perfil_derecho',   'fotos/1/2/perfil_derecho.jpg'),
  (2, 'perfil_izquierdo', 'fotos/1/2/perfil_izquierdo.jpg'),
  (3, 'frente',           'fotos/3/3/frente.jpg');

INSERT INTO citas.cita (paciente_id, medico_id, fecha_hora, tipo, estado, recordatorio_enviado, notas) VALUES
  (1, 1, now() - interval '15 days',  'revaloracion', 'atendida',   TRUE,  NULL),
  (1, 1, now() + interval '105 days', 'consulta',     'programada', FALSE, 'Siguiente aplicación de toxina'),
  (2, 1, now() + interval '10 days',  'revaloracion', 'programada', FALSE, 'Revisar respuesta al peeling'),
  (3, 2, now() + interval '5 days',   'revaloracion', 'programada', FALSE, NULL),
  (4, 2, now() + interval '2 days',   'consulta',     'programada', FALSE, 'Primera consulta'),
  (5, 1, now() - interval '3 days',   'consulta',     'cancelada',  TRUE,  'Paciente canceló');

INSERT INTO bitacora.registro (usuario_id, paciente_id, accion, modulo, tabla, registro_id, detalle, fecha) VALUES
  (1, 1, 'alta',         'pacientes',  'paciente',       1, '{"campo": "folio"}',      now() - interval '30 days'),
  (1, 1, 'alta',         'expediente', 'nota_evolucion', 1, NULL,                      now() - interval '30 days'),
  (1, 1, 'consulta',     'pacientes',  'paciente',       1, NULL,                      now() - interval '15 days'),
  (2, 3, 'alta',         'expediente', 'nota_evolucion', 4, '{"corrige_nota_id": 3}',  now() - interval '9 days'),
  (1, 2, 'modificacion', 'pacientes',  'paciente',       2, '{"campo": "telefono"}',   now() - interval '5 days');
