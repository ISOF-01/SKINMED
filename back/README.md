# SKINMED: Backend

FastAPI + PostgreSQL + SQLAlchemy 2.0. Base de datos: Gustavo Zavala, Eduardo Perez, Elidor Peñuelas. La API (autenticación, endpoints, pruebas) se construyó encima de esa base.

| Archivo | Contenido |
|---|---|
| `db/schema.sql` | Tablas, llaves y restricciones (la fuente de verdad) |
| `db/seed.sql` | Datos de prueba |
| `docs/der.md` | Diagrama entidad-relación y qué tabla usa cada pantalla |
| `docs/endpoints.md` | **Catálogo de endpoints** (para llenar "Servicios y APIs" en Notion) |
| `app/main.py` | Aplicación FastAPI |
| `app/routers/` | Endpoints: `auth`, `usuarios`, `pacientes`, `clinico` (historia y notas), `archivos` (consentimientos y fotos), `citas` (agenda y bitácora) |
| `app/schemas.py` | Qué recibe y qué regresa cada endpoint |
| `app/security.py` | Contraseñas con bcrypt y sesión con JWT |
| `app/models.py`, `app/database.py` | Modelos y conexión |
| `app/storage.py` | Dónde viven firmas y fotos: bucket de Neon Object Storage o disco |
| `neon.ts`, `package.json` | Servicios de Neon del proyecto (declara el bucket `uploads`, privado). Node solo se usa para que `neon deploy` lea este archivo; el backend no lo necesita para correr |
| `tests/` | `test_schema.py` (base), `test_api.py` (API), `test_storage.py` (bucket) y `bd.py` (conexión de las pruebas) |

## Ponerlo a funcionar
Funciona con **pip** o con **[uv](https://docs.astral.sh/uv/)**, el que tengas. Con uv no hay que instalar nada a mano: `uv run` crea el `.venv` e instala lo de `pyproject.toml` la primera vez; con pip las dependencias vienen de `requirements.txt` (de preferencia dentro de un entorno virtual).

**1. Configuración (igual para los dos):**
```bash
# PowerShell: copia .env.example a .env y configura DATABASE_URL con tu URL de Neon.
Copy-Item .env.example .env         # Linux/macOS: cp .env.example .env
set SECRET_KEY=una-clave-larga-y-aleatoria
```

**2. Dependencias, base y servidor**, con pip:
```bash
pip install -r requirements.txt
alembic upgrade head                # crea las tablas en la base de DATABASE_URL
# opcional, solo desarrollo: datos de prueba con  psql "<tu URL>" -f db/seed.sql
python -m app.seed_passwords        # solo desarrollo: contraseña skinmed123 para los usuarios del seed
fastapi dev                         # o: python -m uvicorn app.main:app --reload
```

o con uv (los mismos pasos, con `uv run` delante):
```bash
uv run alembic upgrade head
uv run python -m app.seed_passwords # solo desarrollo
uv run fastapi dev
```
Todas las rutas cuelgan de `/api` (ej. `POST /api/auth/login`; se cambia con `API_PREFIX`). Abre `http://localhost:8000/docs`: ahí se prueba cada endpoint (botón **Authorize**, pega el token que devuelve `/auth/login`).

Usuario de prueba: `zaulo.alcaraz@skinmed.test` / `skinmed123`.

### Base local con `seed.sql`: fotos y firmas de ejemplo
Las filas del seed apuntan a fotos y firmas que no existen. Para no ver "Foto no disponible", crea dibujos de ejemplo (nunca fotos de personas) en `STORAGE_DIR`:
```bash
python -m scripts.cargar_archivos_ejemplo          # con uv: uv run python -m scripts.cargar_archivos_ejemplo
```
Solo escribe en disco: si tu `.env` trae las credenciales del bucket de Neon, se niega. En ese caso corre el script y el backend sin ellas, p. ej. `AWS_ACCESS_KEY_ID= uv run fastapi dev`. La carpeta `storage/` no se sube a git.

## Fotos y firmas en Neon Object Storage
Con la cuenta de Neon del equipo, dentro de `back/`:
```bash
neon login                                   # una vez por computadora
neon link --project-id purple-brook-58364611 --branch production
```
`neon link` escribe en `.env` la `DATABASE_URL` y las credenciales del bucket. Nadie tiene que pasar llaves por chat. El bucket es **privado**: el navegador nunca lo ve directo, el backend revisa la sesión del médico y registra la consulta en la bitácora antes de entregar cada imagen. Las pruebas nunca escriben en el bucket.

## Variables de entorno
| Variable | Para qué | Por defecto |
|---|---|---|
| `DATABASE_URL` | Conexión a PostgreSQL; se lee del entorno o del `.env` en la raíz (`postgresql://` se normaliza a `postgresql+psycopg://`) | `postgresql+psycopg://skinmed:skinmed@localhost:5432/skinmed` |
| `SECRET_KEY` (`JWT_SECRET` como alias) | Firma de los tokens. **Cámbiala al desplegar** | clave de desarrollo |
| `GMAIL_USUARIO`, `GMAIL_CONTRASENA_APP` | Cuenta de Gmail del consultorio y su contraseña de aplicación para los recordatorios de citas (ver abajo). Sin ellas, no se envían | sin correo |
| `RECORDATORIO_HORAS_ANTES` | Con cuántas horas de anticipación se avisa al paciente | `24` |
| `RECORDATORIOS_AUTOMATICOS`, `RECORDATORIOS_CADA_MINUTOS` | `0` apaga el envío automático (queda el botón de la Agenda); cada cuántos minutos revisa | `1`, `15` |
| `CONSULTORIO_NOMBRE`, `CONSULTORIO_TELEFONO`, `CONSULTORIO_DIRECCION`, `CORREO_NOMBRE_REMITENTE` | Datos que aparecen en el correo del recordatorio | `SKINMED`, vacío, vacío, `SKINMED` |
| `CORS_ORIGINS` (`CORS_ORIGIN` como alias) | Orígenes del frontend, separados por coma | `*` |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION` | Credenciales del bucket de Neon Object Storage. Las escribe `neon deploy` / `neon link`. Si faltan, los archivos van a `STORAGE_DIR` | sin bucket |
| `STORAGE_BUCKET` | Bucket donde van firmas y fotos | `uploads` |
| `STORAGE_DIR` | Carpeta para firmas y fotos cuando no hay bucket. Al arrancar, el log avisa si se está usando | `./storage` |
| `TEST_DATABASE_URL` | Base para las pruebas, con conexión directa. Si no está, se usa `DATABASE_URL_UNPOOLED` | sin definir |
| `TOKEN_HORAS` | Duración de la sesión | `8` |
| `BCRYPT_COSTO` | Costo de bcrypt para las contraseñas. Las guardadas con otro costo se vuelven a cifrar solas al iniciar sesión | `10` |
| `INTENTOS_MAXIMOS`, `INTENTOS_MINUTOS` | Contraseñas incorrectas seguidas (login, salida del modo captura, cambio de contraseña) antes de bloquear, y por cuántos minutos | `5`, `15` |
| `CONSENTIMIENTO_VIGENCIA_DIAS` | Días que cubre una carta de consentimiento de tratamiento (`0` = no caduca). "Otro procedimiento" solo cubre el día en que se firma | `365` |
| `CRON_SECRET` | Solo si el backend no corre siempre (p. ej. Vercel): clave del cron que envía los recordatorios (ver abajo) | sin cron |

## Recordatorios de citas por Gmail
El backend le escribe al paciente (al correo de su ficha) **un solo correo por cita**, un día antes. Cada 15 minutos revisa qué citas ya están a menos de 24 h y aún no tienen recordatorio; la cita queda marcada y no se repite; en la Agenda también hay un botón para mandarlos en el momento o reenviar el de una cita.

1. En la cuenta de Gmail del consultorio activa la **verificación en 2 pasos**.
2. Crea una **contraseña de aplicación** en https://myaccount.google.com/apppasswords (nombre: SKINMED). Google muestra 16 letras.
3. En `back/.env`:
   ```
   GMAIL_USUARIO=skinmed.consultorio@gmail.com
   GMAIL_CONTRASENA_APP=abcd efgh ijkl mnop
   CONSULTORIO_TELEFONO=668 123 4567
   ```
4. Reinicia el backend. En el log aparece `Recordatorios por Gmail activos`.

El correo solo lleva fecha, hora, tipo de cita y médico (nunca notas ni datos clínicos). Cada envío marca la cita (`recordatorio_enviado`) y queda en la bitácora; si se reprograma, se vuelve a avisar. Gmail permite unos 500 correos al día por cuenta. Si el backend corre en varios procesos, cada cita se bloquea mientras se envía, así que nunca sale dos veces.

**Si el backend no está siempre encendido** (Vercel u otro servicio serverless), el reloj de 15 minutos no corre. En ese caso define `CRON_SECRET` (una clave larga al azar) y programa un cron cada hora que llame a `GET /api/citas/recordatorios/cron` con la cabecera `Authorization: Bearer <CRON_SECRET>`. En Vercel basta con `CRON_SECRET` en las variables del proyecto y en `vercel.json`:
```json
{ "crons": [{ "path": "/api/citas/recordatorios/cron", "schedule": "0 * * * *" }] }
```
Pon también `RECORDATORIOS_AUTOMATICOS=0` para que no intente correr el reloj.

### En Render con el plan gratuito
El plan gratuito de Render **apaga el backend tras 15 minutos sin visitas** y lo vuelve a prender con la siguiente petición (tarda de 30 s a 1 min). Mientras está apagado, el reloj de los recordatorios no corre. Para que salgan igual, sin pagar:

1. En Render → el servicio del backend → **Environment**, agrega `CRON_SECRET` con una clave larga al azar (por ejemplo, la salida de `python -c "import secrets; print(secrets.token_urlsafe(32))"`). Deja `RECORDATORIOS_AUTOMATICOS` sin definir (o en `1`).
2. En https://cron-job.org (gratis) crea un cronjob:
   - **URL:** `https://<tu-backend>.onrender.com/api/citas/recordatorios/cron`
   - **Horario:** cada hora.
   - **Avanzado → Encabezados:** `Authorization` = `Bearer <tu CRON_SECRET>`.
3. Prueba con **Ejecutar ahora**: debe responder `{"enviados": …, "sin_correo": …, "fallidos": …}`.

Cada hora el cron despierta al backend y envía los pendientes. Si el backend estaba apagado, cron-job.org puede marcar *timeout* (espera solo 30 s), pero no importa: al despertar, el propio backend revisa y envía los recordatorios en su primer minuto. Dos envíos simultáneos no duplican correos (cada cita se bloquea mientras se envía).

No pongas el cron más seguido para mantener el backend siempre despierto: Render lo considera abuso del plan gratuito. Si los médicos notan la espera del primer acceso del día, el plan Starter de Render quita el apagado.

## Pruebas
```bash
python -m pytest tests          # con uv: uv run pytest tests. Necesita PostgreSQL con conexión directa (sin pooler)
```
Crean y borran sus propios esquemas (`skinmed_test`, `skinmed_api_test`); no tocan tus datos.

**Nunca por el pooler.** Las pruebas usan `TEST_DATABASE_URL` o, si no existe, `DATABASE_URL_UNPOOLED` (la escribe `neon link`), y se niegan a correr si el host termina en `-pooler`. Con el pooler de Neon, el esquema de prueba se quedaría pegado en las conexiones que usa la app y, al borrarse, la app dejaría de encontrar sus tablas. De preferencia apunta `TEST_DATABASE_URL` a una rama de Neon aparte (se crea desde la consola de Neon), no a `production`.

## Antes de entregar / desplegar
- Definir `SECRET_KEY` y poner `CORS_ORIGINS` con la dirección real del frontend. No hay registro público: la primera cuenta de administrador se crea con `python -m scripts.crear_admin` y las demás desde la pantalla Usuarios.
- Usar HTTPS: el expediente clínico es información sensible.
- Todos los médicos ven todos los pacientes (no hay asignación por médico). El expediente clínico solo lo ven las cuentas **con cédula profesional** (NOM-004): un administrador sin cédula solo administra cuentas y consulta la bitácora.
- Tras 5 contraseñas incorrectas seguidas se bloquea 15 minutos (login, salida del modo captura y cambio de contraseña); el contador vive en memoria de cada proceso. Cambiar la contraseña o desactivar una cuenta cierra sus sesiones abiertas en otros dispositivos. No hay recuperación de contraseña: el administrador pone una temporal en Usuarios.
- La bitácora anota siempre las altas, los cambios y las descargas (PDF). Una consulta simple que el mismo usuario repite en menos de 10 minutos (recargar el expediente, por ejemplo) se anota una sola vez.
- La historia clínica guarda una copia de cómo estaba antes de cada cambio (`GET /pacientes/{id}/historia-clinica/versiones`).
- Las cartas de consentimiento de tratamiento vencen a los 365 días (`CONSENTIMIENTO_VIGENCIA_DIAS`), y por tratamiento cuenta la más reciente: si el paciente firmó después un rechazo, ya no cubre.
- Firmas y fotos viven en el bucket privado `uploads` de Neon (rama `production`). El servidor necesita las 4 variables `AWS_*`; si usan `storage/` en disco, debe respaldarse junto con la base.

Si cambias una tabla, cambia `schema.sql` **y** `models.py`, y crea una migración nueva (`alembic revision -m "descripción"`). No edites `migrations/versions/0001_*`. Las pruebas fallan si un modelo tiene una columna que no existe en el SQL.
