# front · Frontend

React + Vite + TypeScript. Responsable: equipo de Diseño y Frontend.

## Cómo correrlo

```bash
cp .env.example .env
npm install
npm run dev      # http://localhost:5173 (también accesible desde la tablet en la misma red)
npm run build    # revisa tipos y genera la versión de producción
```

`VITE_API_URL` en `.env` apunta al backend (por defecto `http://localhost:8000/api`). No hay datos de prueba en el frontend: todas las pantallas usan el backend real. Se trabaja con el **backend y la base de producción**: pídele a **Jorge** los archivos **`.env`** (`front/.env` con la URL del backend en `VITE_API_URL` y, si corres el backend, `back/.env`) y la **cuenta de pruebas del médico**. Los `.env` nunca se suben a git. Como es la base real, usa solo la cuenta de pruebas y pacientes de prueba, y nunca corras `pytest` contra producción.

## Mismo esquema que el backend

El frontend usa **exactamente** los schemas del backend; no hay tipos escritos a mano ni traducciones:

1. El backend exporta su contrato: `back/docs/api/openapi.json` (`cd back && python -m scripts.exportar_openapi`). Una prueba (`back/tests/test_contrato.py`) falla si el archivo no está al día.
2. El frontend genera los tipos con `npm run esquema` → `src/lib/esquema.d.ts` (no se edita a mano).
3. `src/lib/esquemas.ts` les da nombre (`Paciente`, `Nota`, `Consentimiento`, `SesionFoto`…) y `src/lib/backend.ts` tiene un método por endpoint (`backend.pacientes.ver(id)`, `backend.notas.crear(id, datos)`…).

Si a una pantalla le falta un dato, **se agrega en el backend** (schema + endpoint), se exporta el contrato y se corre `npm run esquema`; nunca se inventa en el frontend. La sesión (token JWT) vive en `src/lib/sesion.ts`; un 401 manda al inicio de sesión.

### Fotos

La autorización de fotos sale del módulo de consentimientos (una sola fuente). Solo cuenta un **Sí**: un **No** o la falta de firma bloquean la captura (el backend también responde 403).

La cámara del navegador solo funciona en `localhost` o con HTTPS. Desde la tablet por IP local (`http://192.168…`) se usa el botón de la cámara, que abre la app de cámara del sistema.

## Estructura

```
src/
├── app/            # rutas y layout general (menú lateral)
├── components/     # componentes compartidos (Botón, Campo, Alerta…), igual que en Figma
├── features/       # una carpeta por módulo, con sus pantallas
├── lib/backend.ts  # un método por endpoint del backend (lib/api.ts hace las peticiones)
├── lib/esquemas.ts # tipos del backend (generados en lib/esquema.d.ts con `npm run esquema`)
└── styles/         # tokens de la guía de estilos y estilos globales
docs/
└── manual-usuario/ # manual para el doctor (Pruebas y Apoyo General)
```

## Reglas

- Cada pantalla vive en la carpeta de su módulo, dentro de `features/`. Ejemplo: `features/fotos/GaleriaPage.tsx`.
- Los colores, espacios y radios salen de `styles/tokens.css`, que copia las variables de Figma. No se escriben colores sueltos en el código.
- Las llamadas al backend se hacen con `lib/api.ts`, no con `fetch` directo.
- Se diseña primero para tablet (1024×768 horizontal y 768×1024 vertical).
- Estilos con Tailwind CSS 4: las clases (`bg-azul-600`, `text-gris-700`, `rounded-md`…) vienen de `styles/tokens.css` vía `styles/tailwind.css`.
- Componentes base estilo shadcn/ui en `components/ui/` (Button, Card, Badge, Input, Textarea, Field, Segmented, Callout).

## Pantallas por módulo

| Módulo | Pantallas | Diseño |
|---|---|---|
| acceso | Inicio de sesión (las cuentas las crea el administrador en Usuarios) | Irasema, Jesús |
| inicio | Panel principal | Irasema |
| pacientes | Lista de pacientes, Alta de paciente | Jesús |
| expediente | Vista del expediente, Historia clínica, Nueva consulta y procedimientos | Said |
| captura | Entrega de tablet, Ficha por pasos, Salida del modo captura | Carlos |
| consentimientos | Consentimiento informado, Autorización de fotos, Consentimientos firmados | Yuriana |
| fotos | Captura de fotografías, Galería de fotos | Evelyn |
| fotos | Comparación antes y después | Mirtha |
| citas | Agenda de citas y recordatorios | Irasema |
| bitacora | Bitácora de cambios | Mirtha |
| perfil | Perfil del médico | Mirtha |
