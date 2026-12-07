# SKINMED: Catálogo de endpoints

Todos exigen `Authorization: Bearer <token>` excepto `/auth/login` y `/salud`. No hay registro público: las cuentas las crea el administrador en `/admin/usuarios`.
Todas las rutas cuelgan de `/api` (ej. `POST /api/pacientes`); en la tabla se omite el prefijo.
La documentación interactiva (probar cada endpoint) está en `http://localhost:8000/docs`.

| Endpoint | Método | Descripción | Entrada (request) | Regresa | Pantallas |
|---|---|---|---|---|---|
| `/auth/login` | POST | Inicia sesión | `{ correo, contraseña }` | `{ access_token, token_type, usuario }` | Inicio de sesión |
| `/auth/verificar-contrasena` | POST | Confirma la contraseña del médico con sesión (salir del modo captura) | `{ contraseña }` | `{ valida: true }` o 403 | Salida del modo captura |
| `/auth/me` | GET | Médico con sesión iniciada | token | usuario | Perfil del médico |
| `/usuarios/{id}` | GET | Datos de un médico | id en la URL + token | usuario | Panel principal, Perfil |
| `/usuarios/{id}` | PATCH | Edita tu propio perfil. Para cambiar la contraseña manda también la actual (403 si no coincide) | `{ nombre?, cedula_profesional?, especialidad?, contraseña?, contraseña_actual? }` | usuario | Perfil del médico |
| `/pacientes` | GET | Lista con última visita y próxima revaloración | `?q=&activo=&limit=&offset=` | lista de pacientes | Lista de pacientes |
| `/pacientes` | POST | Alta (folio automático) | `{ nombre, apellidos, fecha_nacimiento?, sexo?, telefono?, correo?, domicilio?, ocupacion?, estado_civil?, contacto_emergencia?, alergias?, escolaridad?, lugar_nacimiento?, entidad?, grupo_sanguineo? }` | paciente | Alta de paciente |
| `/pacientes/{id}` | GET | Ficha del paciente | id | paciente | Ficha del paciente |
| `/pacientes/{id}` | PATCH | Edita o da de baja (`activo=false`) | campos a cambiar | paciente | Ficha del paciente |
| `/pacientes/{id}/historia-clinica/versiones` | GET | Cómo estaba la historia antes de cada cambio (la más reciente primero); en pantalla: botón "Cambios anteriores" | id | `[{ id, historia_id, usuario_id, usuario_nombre, fecha, campos, datos }]` | Historia clínica |
| `/pacientes/{id}/historia-clinica` | GET / POST / PATCH | Historia clínica (una por paciente) | campos NOM-004, antecedentes Sí/No (`heredofamiliares`, `patologicos`, `no_patologicos`, `gineco_obstetricos`), presión de ambos brazos, `fototipo`, `tipo_piel`, `exploracion_sistemas`, `pronostico: bueno\|reservado\|malo` | historia (con `imc` calculado) | Historia clínica |
| `/captura/sesiones/{paciente_id}/iniciar` | POST | El médico entrega la tablet al paciente (modo captura) | id del paciente + token | `{ sesion_id, paciente }`. El `sesion_id` va firmado: solo sirve para ese paciente y ese médico, y vence a las 3 horas | Entrega de tablet |
| `/captura/sesiones/{sesion_id}/ficha` | PUT | El paciente guarda los cambios de su ficha (403 si la sesión no es válida o venció) | campos del paciente | paciente | Ficha · Paso 1 |
| `/captura/sesiones/{sesion_id}/antecedentes` | PUT | El paciente contesta sus antecedentes; se guardan en la historia clínica (la crea si no existe). Solo cambian las secciones enviadas | `{ heredofamiliares?, patologicos?, no_patologicos?, gineco_obstetricos? }` | historia clínica | Ficha · Paso 2 |
| `/captura/sesiones/{sesion_id}/finalizar` | POST | El médico recupera la tablet con su contraseña (403 si no coincide). Funciona aunque la sesión haya vencido | `{ contraseña }` | `{ finalizada, paciente_id }` | Salida del modo captura |
| `/pacientes/{id}/notas` | GET | Notas del expediente (recientes primero) | id | lista de notas | Vista del expediente |
| `/pacientes/{id}/notas` | POST | Nueva consulta (no se edita después) | `{ motivo, evolucion, signos?, diagnostico?, plan?, corrige_nota_id?, procedimientos: [{ zona, producto, cantidad, unidad, observaciones? }] }` | nota | Nueva consulta y procedimientos |
| `/notas/{id}` | GET | Detalle de una nota | id | nota | Vista del expediente |
| `/pacientes/{id}/consentimientos` | GET | Consentimientos firmados | id | lista | Consentimientos firmados |
| `/pacientes/{id}/consentimientos` | POST | Registra consentimiento | `{ tipo: tratamiento\|fotografia\|ficha, tratamiento?, respuesta: acepta\|rechaza (obligatoria en fotografia), texto_carta, firma_base64, lugar?, testigo1_nombre? + testigo1_firma_base64?, testigo2_nombre? + testigo2_firma_base64? }` | consentimiento (con `testigos` y `pdf_url`) | Consentimiento informado, Autorización de fotografías |
| `/consentimientos/{id}/firma` | GET | Imagen de la firma | id | PNG | Consentimientos firmados |
| `/consentimientos/{id}/testigos/{1\|2}/firma` | GET | Imagen de la firma de un testigo | id, número | PNG | Consentimientos firmados |
| `/consentimientos/{id}/pdf` | GET | Carta firmada en PDF (texto, datos y firmas) | id | PDF | Consentimientos firmados |
| `/pacientes/{id}/sesiones-foto` | GET | Galería (antes y después) | id | sesiones con sus fotos | Galería, Comparación |
| `/pacientes/{id}/sesiones-foto` | POST | Abre sesión (exige consentimiento de fotografía). Sin `nota_id` (seguimiento) marca como atendidas las revaloraciones programadas de hoy o antes | `{ nota_id? }` | sesión | Captura de fotografías |
| `/sesiones-foto/{id}/fotografias` | POST | Sube una foto (multipart) | `angulo` + `archivo` (JPG/PNG, máx. 10 MB) | foto | Captura de fotografías |
| `/fotografias/{id}/archivo` | GET | Imagen de la foto | id | JPG/PNG | Galería, Comparación |
| `/citas` | GET | Agenda | `?desde=&hasta=&medico_id=&paciente_id=&estado=` | lista de citas | Agenda |
| `/citas` | POST | Agenda cita o revaloración (422 en un día que ya pasó; hoy sí, aunque la hora haya pasado) | `{ paciente_id, fecha_hora, tipo, medico_id?, notas? }` | cita | Agenda |
| `/citas/{id}` | PATCH | Reprograma, cancela o marca atendida (409 si la cita es de un día que todavía no llega; 422 si se reprograma a un día que ya pasó). Reprogramar deja pendiente el recordatorio | `{ fecha_hora?, tipo?, estado?, notas? }` | cita | Agenda |
| `/citas/recordatorios/configuracion` | GET | Si los recordatorios por Gmail están activos (son opcionales) | – | `{ activos }` | Agenda (muestra u oculta los botones) |
| `/citas/recordatorios/enviar` | POST | Envía por Gmail los recordatorios pendientes de las próximas 24 h (el backend también lo hace solo cada 15 min) | – | `{ enviados, sin_correo, fallidos }` | Agenda |
| `/citas/{id}/recordatorio` | POST | Envía (o reenvía) por Gmail el recordatorio de una cita | id | cita | Agenda |
| `/bitacora` | GET | Quién consultó, agregó o modificó qué | `?paciente_id=&usuario_id=&accion=&desde=&hasta=` | lista | Bitácora de cambios |
| `/salud` | GET | Comprobar que el servidor está arriba | – | `{ estado: "ok" }` | – |

## Reglas que aplica la API
- Los pacientes nunca se borran (no hay DELETE): se dan de baja con `activo=false`, y ya no admiten notas, citas ni fotos.
- Las notas no se editan: una corrección es una nota nueva con `corrige_nota_id` (del mismo paciente).
- No se abren sesiones ni se suben fotos salvo que la autorización `tipo='fotografia'` más reciente sea `respuesta='acepta'`; solo una foto por ángulo en cada sesión.
- Cada consulta, alta o modificación del expediente queda en `bitacora` (se guarda qué campo cambió, nunca el valor).
- Fechas: se devuelven en UTC; si el front manda una hora sin zona, se toma como hora de Sinaloa (America/Mazatlan).
- Recordatorios: solo de citas programadas a futuro de pacientes activos con correo; el correo lleva fecha, hora, tipo y médico, nunca notas ni datos clínicos. 503 si Gmail no está configurado, 502 si Gmail rechaza el envío.
- Expediente clínico (pacientes, historia, notas, consentimientos, fotos, citas y modo captura): solo cuentas con cédula profesional; sin ella, 403. La bitácora, el perfil y la administración de cuentas no la piden.
- Consentimientos de tratamiento: por tratamiento cuenta la carta más reciente; no cubre si el paciente la rechazó o si venció (`vigente_hasta`, 365 días por defecto; "Otro procedimiento", solo el día de la firma). La nota responde 409 y dice cuál falta.
- Historia clínica: cada PATCH (y cada respuesta del paciente en el modo captura) guarda antes una copia de cómo estaba.
- Sesiones: 429 tras 5 contraseñas incorrectas seguidas (15 min). Al cambiar la contraseña, los tokens anteriores dejan de valer y la respuesta trae uno nuevo en la cabecera `X-Nuevo-Token`.
- Errores: 401 sin sesión, 403 sin permiso o sin consentimiento, 404 no existe, 409 conflicto (duplicado, paciente de baja), 422 datos inválidos.
