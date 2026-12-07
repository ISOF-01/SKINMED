-- Test data. Run after schema.sql: psql -d skinmed -f db/seed.sql
-- shortcut: password_hash is a placeholder; replace it with a real hash once the auth module picks the algorithm (bcrypt/argon2).

INSERT INTO usuarios (nombre, correo, password_hash, cedula_profesional) VALUES
  ('Dr. Zaulo Emmanuel Alcaraz Hernandez', 'zaulo.alcaraz@skinmed.test', 'PENDIENTE_HASH', '12345678'),
  ('Dra. Laura Méndez Ruiz',               'laura.mendez@skinmed.test',  'PENDIENTE_HASH', '87654321');

-- Administrador del sistema: trabaja como médico y además crea y administra cuentas
INSERT INTO usuarios (nombre, correo, password_hash, especialidad, rol) VALUES
  ('Administrador SKINMED', 'admin@skinmed.test', 'PENDIENTE_HASH', 'Administración', 'admin');

INSERT INTO pacientes (nombre, apellidos, fecha_nacimiento, sexo, telefono, correo, domicilio, ocupacion, alergias) VALUES
  ('María',     'López García',     '1988-03-14', 'F', '6671234567', 'maria.lopez@mail.test',   'Col. Centro, Culiacán',      'Contadora',  'Penicilina'),
  ('José',      'Ramírez Soto',     '1975-11-02', 'M', '6677654321', 'jose.ramirez@mail.test',  'Col. Las Quintas, Culiacán', 'Ingeniero',  NULL),
  ('Ana',       'Torres Medina',    '1992-07-21', 'F', '6679876543', NULL,                      'Col. Chapultepec, Culiacán', 'Diseñadora', 'Lidocaína'),
  ('Fernanda',  'Castro Valdez',    '2000-01-30', 'F', '6671112233', 'fer.castro@mail.test',    'Col. Tierra Blanca, Culiacán','Estudiante', NULL),
  ('Roberto',   'Gutiérrez Félix',  '1968-09-09', 'M', '6674445566', NULL,                      'Col. Guadalupe, Culiacán',   'Comerciante','Látex');

UPDATE pacientes SET estado_civil = 'Soltera(o)', contacto_emergencia = 'Ana Ruiz · 667 765 4321' WHERE id = 1;

INSERT INTO historias_clinicas (paciente_id, medico_id, antecedentes_heredofamiliares, antecedentes_patologicos,
    antecedentes_no_patologicos, antecedentes_gineco_obstetricos, padecimiento_actual, peso_kg, talla_cm,
    presion_arterial, frecuencia_cardiaca, frecuencia_respiratoria, temperatura_c, exploracion_fisica,
    diagnostico, plan_tratamiento, pronostico) VALUES
  (1, 1, 'Madre con diabetes tipo 2', 'Ninguno', 'No fuma, ejercicio 3 veces por semana', 'G1 P1', 'Líneas de expresión en frente',
      62.5, 165.0, '110/70', 72, 16, 36.5, 'Arrugas dinámicas frontales moderadas', 'Arrugas dinámicas frontales', 'Toxina botulínica', 'bueno'),
  (2, 1, 'Padre hipertenso', 'Hipertensión controlada', 'Fuma ocasionalmente', NULL, 'Manchas en pómulos',
      80.0, 175.0, '125/80', 78, 17, 36.7, 'Hiperpigmentación malar bilateral', 'Melasma', 'Peeling químico', 'reservado'),
  (3, 2, 'Sin antecedentes', 'Ninguno', 'No fuma', 'G0', 'Pérdida de volumen en labios',
      55.0, 160.0, '100/65', 70, 15, 36.4, 'Labios con volumen disminuido', 'Hipotrofia labial', 'Ácido hialurónico', 'bueno');

-- Historia clínica estructurada (formato en papel) de la paciente 1
UPDATE historias_clinicas SET
    heredofamiliares = '[{"enfermedad": "Diabetes", "presente": true, "familiares": ["madre", "abuelo_paterno"], "parentesco": "tipo 2"}, {"enfermedad": "Hipertensión arterial", "presente": true, "familiares": ["padre"]}, {"enfermedad": "Cardiopatías", "presente": false, "familiares": []}]',
    patologicos = '{"varicela": {"presente": true, "detalle": "1995"}, "asma": {"presente": false}, "diabetes": {"presente": false}, "cirugias": {"presente": true, "detalle": "Rinoplastia, 2019"}, "medicamentos_actuales": {"presente": true, "detalle": "Anticonceptivo oral"}}',
    no_patologicos = '{"tabaquismo": {"presente": false}, "alcoholismo": {"presente": true, "detalle": "Social, 1 a 2 veces al mes"}, "actividad_fisica": {"presente": true, "detalle": "3 veces por semana"}}',
    gineco_obstetricos = '{"fum": "2026-11-05", "embarazo_actual": false, "lactancia": false, "gestas": 1, "partos": 1}',
    exploracion_sistemas = '{"circulatorio": "Ruidos cardiacos rítmicos, sin soplos", "respiratorio": "Campos pulmonares bien ventilados"}',
    antecedentes_heredofamiliares = 'Abuelo paterno con diabetes desde los 60 años',
    presion_arterial_derecha = '110/70', presion_arterial_izquierda = '112/70',
    fototipo = 'III', tipo_piel = 'mixta'
WHERE paciente_id = 1;

-- A previous version of patient 1's history (before the diagnosis was updated)
INSERT INTO historias_clinicas_versiones (historia_id, paciente_id, usuario_id, fecha, campos, datos) VALUES
  (1, 1, 1, now() - interval '20 days', '["diagnostico"]', '{"diagnostico": "Arrugas dinámicas frontales leves"}');

INSERT INTO notas_evolucion (paciente_id, medico_id, fecha, motivo, evolucion, presion_arterial, frecuencia_cardiaca, diagnostico, plan, corrige_nota_id) VALUES
  (1, 1, now() - interval '30 days', 'Líneas de expresión en la frente', 'Primera aplicación sin complicaciones', '110/70', 72, 'Arrugas dinámicas frontales', 'Revaloración en 15 días', NULL),
  (2, 1, now() - interval '20 days', 'Manchas en mejillas', 'Primera sesión de peeling, eritema leve', '125/80', 78, 'Melasma', 'Protector solar, revaloración en 30 días', NULL),
  (3, 2, now() - interval '10 days', 'Aumento de volumen en labios', 'Aplicación de 1 ml en labio superior', '100/65', 70, 'Hipotrofia labial', 'Revaloración en 15 días', NULL),
  (3, 2, now() - interval '9 days',  'Aumento de volumen en labios', 'Corrección: fue 1 ml repartido en ambos labios', NULL, NULL, 'Hipotrofia labial', 'Revaloración en 15 días', 3),
  (1, 1, now() - interval '15 days', 'Revaloración de toxina', 'Revaloración: buen resultado, retoque mínimo', '112/72', 70, 'Arrugas dinámicas frontales', 'Siguiente aplicación en 4 meses', NULL);

INSERT INTO procedimientos (nota_id, zona, producto, cantidad, unidad, observaciones) VALUES
  (1, 'Frente',          'Toxina botulínica tipo A', 20, 'U',  NULL),
  (1, 'Entrecejo',       'Toxina botulínica tipo A', 15, 'U',  NULL),
  (2, 'Pómulos',         'Ácido glicólico 30%',      1,  'aplicación', 'Tiempo de exposición 3 min'),
  (3, 'Labio superior',  'Ácido hialurónico',        1,  'ml', NULL),
  (5, 'Frente',          'Toxina botulínica tipo A', 4,  'U',  'Retoque');

INSERT INTO consentimientos (paciente_id, medico_id, medico_nombre, medico_cedula, tipo, tratamiento, respuesta, texto_carta, firma_ruta, fecha_firma) VALUES
  (1, 1, 'Dr. Zaulo Emmanuel Alcaraz Hernandez', '12345678', 'fotografia',  NULL,                'acepta', 'Autorizo la toma de fotografías con fines exclusivamente clínicos, no publicitarios.', 'firmas/1/fotografia.png', now() - interval '30 days'),
  (1, 1, 'Dr. Zaulo Emmanuel Alcaraz Hernandez', '12345678', 'tratamiento', 'Toxina botulínica', 'acepta', 'Declaro haber sido informado de los riesgos y beneficios de la aplicación de toxina botulínica.', 'firmas/1/toxina.png', now() - interval '30 days'),
  (2, 1, 'Dr. Zaulo Emmanuel Alcaraz Hernandez', '12345678', 'tratamiento', 'Peeling químico',   'acepta', 'Declaro haber sido informado de los riesgos y beneficios del peeling químico.', 'firmas/2/peeling.png', now() - interval '20 days'),
  (3, 2, 'Dra. Laura Méndez Ruiz',               '87654321', 'fotografia',  NULL,                'acepta', 'Autorizo la toma de fotografías con fines exclusivamente clínicos, no publicitarios.', 'firmas/3/fotografia.png', now() - interval '10 days'),
  (3, 2, 'Dra. Laura Méndez Ruiz',               '87654321', 'tratamiento', 'Ácido hialurónico', 'acepta', 'Declaro haber sido informado de los riesgos y beneficios de la aplicación de ácido hialurónico.', 'firmas/3/hialuronico.png', now() - interval '10 days');

-- Patient 1: before (day -30) and after (day -15) for the comparison screen
INSERT INTO sesiones_foto (paciente_id, medico_id, nota_id, fecha) VALUES
  (1, 1, 1, now() - interval '30 days'),
  (1, 1, 5, now() - interval '15 days'),
  (3, 2, 3, now() - interval '10 days');

INSERT INTO fotografias (sesion_id, angulo, ruta_archivo) VALUES
  (1, 'frente',           'fotos/1/1/frente.jpg'),
  (1, 'perfil_derecho',   'fotos/1/1/perfil_derecho.jpg'),
  (1, 'perfil_izquierdo', 'fotos/1/1/perfil_izquierdo.jpg'),
  (2, 'frente',           'fotos/1/2/frente.jpg'),
  (2, 'perfil_derecho',   'fotos/1/2/perfil_derecho.jpg'),
  (2, 'perfil_izquierdo', 'fotos/1/2/perfil_izquierdo.jpg'),
  (3, 'frente',           'fotos/3/3/frente.jpg');

INSERT INTO citas (paciente_id, medico_id, fecha_hora, tipo, estado, recordatorio_enviado, notas) VALUES
  (1, 1, now() - interval '15 days', 'revaloracion', 'atendida',   TRUE,  NULL),
  (1, 1, now() + interval '105 days','consulta',     'programada', FALSE, 'Siguiente aplicación de toxina'),
  (2, 1, now() + interval '10 days', 'revaloracion', 'programada', FALSE, 'Revisar respuesta al peeling'),
  (3, 2, now() + interval '5 days',  'revaloracion', 'programada', FALSE, NULL),
  (4, 2, now() + interval '2 days',  'consulta',     'programada', FALSE, 'Primera consulta'),
  (5, 1, now() - interval '3 days',  'consulta',     'cancelada',  TRUE,  'Paciente canceló');

INSERT INTO bitacora (usuario_id, paciente_id, accion, tabla, registro_id, detalle, fecha) VALUES
  (1, 1, 'alta',         'pacientes',       1, '{"folio": "PAC-000001"}', now() - interval '30 days'),
  (1, 1, 'alta',         'notas_evolucion', 1, NULL,                      now() - interval '30 days'),
  (1, 1, 'consulta',     'pacientes',       1, NULL,                      now() - interval '15 days'),
  (2, 3, 'alta',         'notas_evolucion', 4, '{"corrige_nota_id": 3}',  now() - interval '9 days'),
  (1, 2, 'modificacion', 'pacientes',       2, '{"campo": "telefono"}',   now() - interval '5 days');
