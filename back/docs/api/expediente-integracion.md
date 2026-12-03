# Propuesta: conectar las pantallas del expediente con el backend

> **Estado:** propuesta para discutir. Este PR **no cambia código**; solo documenta las diferencias y el plan.
> Responsable: Said (tarea "Conexión front + back", 2–4 dic).

Las pantallas del expediente (`front/src/features/expediente/`: Vista del expediente, Nueva consulta y Historia clínica) se hicieron con el contrato de [`expediente.md`](./expediente.md). El backend que ya está en `develop` ([`../endpoints.md`](../endpoints.md), `back/app/schemas.py`) usa otro modelo de datos. Las rutas casi coinciden, gracias a los alias de `compat.py`, pero la forma de los datos no.

## Diferencias encontradas

| Pantalla | Lo que espera el front | Lo que da el backend |
|---|---|---|
| Encabezado del paciente | `GET /pacientes/{id}` con `nombre_completo`, `edad`, `alergias: Alergia[]`, `estado`, `proxima_revaloracion` | `PacienteOut` con `nombre` + `apellidos`, `fecha_nacimiento`, `alergias` en texto libre, `activo`; sin edad, estado ni próxima revaloración (esta solo viene en la lista) |
| Médico de la nota | `GET /usuarios/me` | `GET /auth/me` (`UsuarioOut`) |
| Lista de consultas | `GET /pacientes/{id}/consultas?limit&offset` → `{ items, total }`; cada una con `motivo` y `nota { texto, diagnostico, indicaciones, signos_vitales }` | `GET /pacientes/{id}/consultas` (alias de `/notas`) → `NotaOut[]` sin paginar: `evolucion`, `plan`, `diagnostico`, signos sueltos, `medico`, `fecha`; sin `motivo` |
| Nueva consulta | `POST …/consultas` con `motivo`, `nota{…}`, `procedimientos[{ tipo, nombre, zona, producto, cantidad, unidad, consentimiento_id }]`, `proxima_revaloracion` | `NotaIn`: `evolucion`, signos sueltos, `diagnostico`, `plan`, `procedimientos[{ zona, producto (obligatorio), cantidad, unidad, observaciones }]`; la revaloración se crea aparte con `POST /citas` |
| Consentimientos (validación de la nota) | `GET …/consentimientos?vigente=true`, `tratamiento` = tipo de procedimiento | `GET …/consentimientos` sin filtros; `tipo` = `tratamiento`/`fotografia` y el nombre del tratamiento en texto libre |
| Alergias | `GET /pacientes/{id}/alergias` | No existe; las alergias son el texto `PacienteOut.alergias` |
| Historia clínica | Antecedentes Sí/No por renglón (`Antecedente[]`), `exploracion_fisica` como objeto con fototipo, tipo de piel y talla en **metros** | `HistoriaIn/Out` con antecedentes en un texto por grupo, `exploracion_fisica` en texto, `talla_cm` en **centímetros**, `padecimiento_actual`; sin fototipo ni tipo de piel. `GET` responde 404 si aún no existe |
| Rangos | FC 30–220, FR 6–60, temp 34–43 °C, peso 2–350 kg, talla 0.4–2.5 m | FC 20–300, FR 5–80, temp 30–45 °C, peso 0–500 kg, talla 30–250 cm (los del front son más estrictos y caben dentro) |

## Propuesta: traducir en el front, sin cambiar el backend

Las pantallas no se tocan. Toda la adaptación vive en `front/src/features/expediente/api.ts`, en funciones `deBackend…` / `aBackend…`:

- **Paciente:**
  - `nombre_completo = nombre + ' ' + apellidos`.
  - `edad` se calcula con `fecha_nacimiento`.
  - `estado` sale de `activo` y de si hay revaloración pendiente.
  - `alergias` (texto) se separa por comas para el aviso del encabezado.
  - `proxima_revaloracion` viene de `GET /citas?paciente_id={id}&estado=programada`, tomando la primera de tipo `revaloracion`.
- **Médico:** `GET /auth/me`.
- **Consultas:**
  - `NotaOut → Consulta`: `evolucion → nota.texto` y `plan → nota.indicaciones`; los signos se agrupan.
  - `motivo` se guarda como primera línea de `evolucion` (`Motivo: …`) y se separa al leer.
  - La paginación se hace en el cliente.
- **Nueva consulta:**
  - Se arma `NotaIn`. Si `producto` va vacío, se manda el nombre del procedimiento (p. ej. "Toxina botulínica").
  - Si hay fecha de revaloración, después se hace `POST /citas` con `tipo: 'revaloracion'`.
- **Consentimientos:** se filtra en el cliente `tipo = 'tratamiento'` y se compara `tratamiento` con el nombre del procedimiento.
- **Historia clínica:**
  - Cada grupo de antecedentes se guarda como texto legible, un renglón por antecedente (`Diabetes: Sí — Madre, tipo 2`), y se vuelve a leer con el mismo formato. Si el texto no tiene ese formato, se muestra tal cual como nota libre.
  - Talla: metros ↔ centímetros.
  - `GET` con 404 → formulario vacío y el primer guardado crea la historia (`PUT` ya lo hace).

## Lo que necesitamos de Backend

1. **Fototipo y tipo de piel.** No hay dónde guardarlos. Opciones: (a) dos columnas nuevas en `historia_clinica` (`fototipo`, `tipo_piel`), o (b) guardarlos dentro del texto de `exploracion_fisica`. Recomendamos (a).
2. **Procedimiento sin consentimiento (NOM-004).** El backend acepta cualquier procedimiento aunque no haya consentimiento firmado. Proponemos agregar `consentimiento_id` (o `tipo`) a `ProcedimientoIn` y responder **409** si falta. Mientras tanto, el front lo valida, pero se puede saltar llamando directo a la API.
3. **Motivo de la consulta (opcional).** Un campo `motivo` en `NotaIn/NotaOut` evitaría guardarlo dentro de `evolucion`.

## Siguiente paso

Si el equipo está de acuerdo, se implementa la traducción en un PR aparte (`feature/expediente-conexion-back`) con pruebas contra el backend local, y se actualiza [`expediente.md`](./expediente.md) para que refleje el modelo real.
