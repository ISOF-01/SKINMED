# db · PostgreSQL

Responsable: equipo de Backend.

- `init/`: scripts que se ejecutan **solo la primera vez** que se crea el contenedor (`docker compose up -d` desde `back/`). Se corren en orden alfabético:
  - `001_esquema.sql`: un esquema por módulo con sus tablas, llaves y restricciones.
  - `002_datos_prueba.sql`: 2 médicos, 5 pacientes y datos en todas las tablas.
- Para volver a correrlos: `docker compose down -v` (borra los datos locales) y luego `docker compose up -d`.
- Diagrama entidad-relación y qué tabla usa cada pantalla: [der.md](der.md).

Conexión local: `postgresql://skinmed:skinmed@localhost:5432/skinmed`

Si cambias una tabla, cambia también su `models.py` en `src/modules/<modulo>/`. `python -m pytest tests` (desde `back/`) avisa si un modelo pide una columna que no existe.
