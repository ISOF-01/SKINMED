# front · Frontend

React + Vite + TypeScript. Responsable: equipo de Diseño y Frontend.

## Cómo correrlo

```bash
cp .env.example .env
npm install
npm run dev      # http://localhost:5173 (también accesible desde la tablet en la misma red)
npm run build    # revisa tipos y genera la versión de producción
```

`VITE_API_URL` en `.env` apunta al backend (por defecto `http://localhost:3000/api`). Para usar datos de prueba sin backend (pantallas del expediente), pon `VITE_USAR_MOCK=true` en `front/.env` y reinicia `npm run dev`; funciona igual en Windows (PowerShell/cmd), macOS y Linux.

### Datos de prueba de fotos

Con `VITE_USAR_MOCK=true`, el paciente 142 tiene 3 sesiones de fotos con imágenes de prueba (`features/fotos/mock-fotos/`, una por sesión y ángulo: `s{sesión}-{ángulo}.jpg`). Solo se usan en modo mock; con el backend real las fotos vienen del servidor.

Para probar la galería con muchos procedimientos, el mock de fotos agrega 7 procedimientos de 2025-2026 a la paciente 142 (en total 9, dos con la revaloración vencida). Ese historial solo existe en `features/fotos/mock.ts`; no aparece en las pantallas del expediente.

La autorización de fotos sale del módulo de consentimientos (una sola fuente). Solo cuenta un **Sí**: un **No**, una respuesta que el servidor no guardó o la falta de firma bloquean la captura. En los datos de prueba de consentimientos la paciente 142 firmó que **no** autoriza, así que la captura empieza bloqueada. Para probar:

- `/pacientes/142/fotos/captura?escenario=autorizada`: permite tomar fotos sin pasar por la firma de prueba.
- Flujo completo: en la captura bloqueada toca "Firmar autorización en tablet", responde **Sí** y firma; después regresa con el botón Atrás del navegador (sin recargar, porque los datos de prueba viven en memoria).
- `/pacientes/142/fotos?escenario=vacio`: paciente sin fotos (estado vacío).

Con el backend real la captura queda bloqueada hasta que el servidor guarde la respuesta de la autorización (issue #6).

La cámara del navegador solo funciona en `localhost` o con HTTPS. Desde la tablet por IP local (`http://192.168…`) se usa el botón de la cámara, que abre la app de cámara del sistema.

## Estructura

```
src/
├── app/            # rutas y layout general (menú lateral)
├── components/     # componentes compartidos (Botón, Campo, Alerta…), igual que en Figma
├── features/       # una carpeta por módulo, con sus pantallas
├── lib/api.ts      # cliente para llamar al backend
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
| acceso | Inicio de sesión, Registro | Irasema, Jesús |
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
