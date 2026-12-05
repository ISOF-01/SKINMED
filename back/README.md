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
| `CODIGO_REGISTRO` | Si se define, `/auth/registro` exige ese código (evita que cualquiera cree una cuenta de médico) | sin código |
| `CORS_ORIGINS` (`CORS_ORIGIN` como alias) | Orígenes del frontend, separados por coma | `*` |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION` | Credenciales del bucket de Neon Object Storage. Las escribe `neon deploy` / `neon link`. Si faltan, los archivos van a `STORAGE_DIR` | sin bucket |
| `STORAGE_BUCKET` | Bucket donde van firmas y fotos | `uploads` |
| `STORAGE_DIR` | Carpeta para firmas y fotos cuando no hay bucket. Al arrancar, el log avisa si se está usando | `./storage` |
| `TEST_DATABASE_URL` | Base para las pruebas, con conexión directa. Si no está, se usa `DATABASE_URL_UNPOOLED` | sin definir |
| `TOKEN_HORAS` | Duración de la sesión | `8` |

## Pruebas
```bash
python -m pytest tests          # con uv: uv run pytest tests. Necesita PostgreSQL con conexión directa (sin pooler)
```
Crean y borran sus propios esquemas (`skinmed_test`, `skinmed_api_test`); no tocan tus datos.

**Nunca por el pooler.** Las pruebas usan `TEST_DATABASE_URL` o, si no existe, `DATABASE_URL_UNPOOLED` (la escribe `neon link`), y se niegan a correr si el host termina en `-pooler`. Con el pooler de Neon, el esquema de prueba se quedaría pegado en las conexiones que usa la app y, al borrarse, la app dejaría de encontrar sus tablas. De preferencia apunta `TEST_DATABASE_URL` a una rama de Neon aparte (se crea desde la consola de Neon), no a `production`.

## Antes de entregar / desplegar
- Definir `SECRET_KEY` y `CODIGO_REGISTRO`, y poner `CORS_ORIGINS` con la dirección real del frontend.
- Usar HTTPS: el expediente clínico es información sensible.
- Todos los médicos ven todos los pacientes (el esquema no tiene roles ni asignación por médico).
- No hay límite de intentos de login ni recuperación de contraseña.
- Firmas y fotos viven en el bucket privado `uploads` de Neon (rama `production`). El servidor necesita las 4 variables `AWS_*`; si usan `storage/` en disco, debe respaldarse junto con la base.

Si cambias una tabla, cambia `schema.sql` **y** `models.py`, y crea una migración nueva (`alembic revision -m "descripción"`). No edites `migrations/versions/0001_*`. Las pruebas fallan si un modelo tiene una columna que no existe en el SQL.
