# Diagrama entidad-relación

Un esquema de PostgreSQL por módulo. Los nombres de las tablas son `esquema.tabla`.

```mermaid
erDiagram
    usuario ||--o{ historia_clinica : elabora
    usuario ||--o{ nota_evolucion : escribe
    usuario ||--o{ consulta : atiende
    usuario ||--o{ sesion_captura : activa
    usuario ||--o{ consentimiento : recaba
    usuario ||--o{ sesion_foto : toma
    usuario ||--o{ cita : agenda
    usuario ||--o{ registro : genera

    paciente ||--o| historia_clinica : tiene
    paciente ||--o{ nota_evolucion : tiene
    paciente ||--o{ consulta : tiene
    paciente ||--o{ sesion_captura : llena
    paciente ||--o{ consentimiento : firma
    paciente ||--o{ sesion_foto : tiene
    paciente ||--o{ cita : tiene
    paciente |o--o{ registro : "cambios de"

    nota_evolucion |o--o{ nota_evolucion : corrige
    nota_evolucion |o--o{ consulta : documenta
    consulta ||--|{ procedimiento : incluye
    consulta |o--o{ sesion_foto : "fotos de"
    sesion_foto ||--|{ fotografia : contiene

    usuario {
        int id PK
        varchar nombre
        varchar correo UK
        varchar password_hash
        varchar cedula_profesional
        bool activo
        timestamptz creado_en
    }
    paciente {
        int id PK
        varchar folio UK "EXP-2026-0001 automático"
        timestamptz fecha_registro
        varchar nombre
        varchar apellidos
        date fecha_nacimiento
        char sexo "F M O"
        varchar telefono
        varchar correo
        text domicilio
        varchar ocupacion
        text alergias
        bool activo
    }
    historia_clinica {
        int id PK
        int paciente_id FK,UK
        int medico_id FK
        timestamptz fecha
        text antecedentes "heredofamiliares, patológicos, no patológicos, gineco-obstétricos"
        text padecimiento_actual
        numeric signos_vitales "peso, talla, TA, FC, FR, temperatura"
        text exploracion_fisica
        text diagnostico
        text plan_tratamiento
        text pronostico
    }
    nota_evolucion {
        int id PK
        int paciente_id FK
        int medico_id FK
        timestamptz fecha
        text evolucion
        varchar signos_vitales "TA, FC, temperatura, peso"
        text diagnostico
        text plan
        int corrige_nota_id FK
    }
    consulta {
        int id PK
        int paciente_id FK
        int medico_id FK
        int nota_id FK
        timestamptz fecha
        text motivo
    }
    procedimiento {
        int id PK
        int consulta_id FK
        varchar zona
        varchar producto
        numeric cantidad
        varchar unidad
        text observaciones
    }
    sesion_captura {
        int id PK
        int paciente_id FK
        int medico_id FK
        timestamptz iniciada_en
        timestamptz finalizada_en
    }
    consentimiento {
        int id PK
        int paciente_id FK
        int medico_id FK
        varchar tipo "tratamiento fotografia"
        varchar tratamiento
        text texto_carta
        varchar firma_ruta
        timestamptz fecha_firma
    }
    sesion_foto {
        int id PK
        int paciente_id FK
        int medico_id FK
        int consulta_id FK
        timestamptz fecha
    }
    fotografia {
        int id PK
        int sesion_id FK
        varchar angulo "frente perfil_derecho perfil_izquierdo"
        varchar ruta_archivo
        timestamptz creado_en
    }
    cita {
        int id PK
        int paciente_id FK
        int medico_id FK
        timestamptz fecha_hora
        varchar tipo "consulta revaloracion"
        varchar estado "programada atendida cancelada"
        bool recordatorio_enviado
        text notas
    }
    registro {
        bigint id PK
        int usuario_id FK
        int paciente_id FK
        varchar accion "consulta alta modificacion"
        varchar modulo
        varchar tabla
        int registro_id
        jsonb detalle
        timestamptz fecha
    }
```

## Tablas por módulo

| Esquema.tabla | Para qué | Pantallas |
|---|---|---|
| `usuarios.usuario` | Médicos; su nombre y cédula se imprimen en cada nota | Inicio de sesión, Registro, Perfil del médico |
| `pacientes.paciente` | Datos generales; folio y fecha automáticos | Alta, Lista de pacientes, encabezado del expediente |
| `expediente.historia_clinica` | Apartados de la NOM-004, una por paciente | Historia clínica |
| `expediente.nota_evolucion` | Notas de evolución; no se editan, una corrección es una nota nueva | Vista del expediente |
| `consultas.consulta`, `consultas.procedimiento` | Consulta con varios procedimientos (zona, producto, cantidad) | Nueva consulta y procedimientos |
| `captura.sesion_captura` | Inicio y fin del modo captura en la tablet | Entrega de tablet, Ficha por pasos, Salida del modo captura |
| `consentimientos.consentimiento` | Cartas firmadas; `tipo='fotografia'` es la autorización de fotos | Consentimiento con firma, Autorización de fotografías, Consentimientos firmados |
| `fotos.sesion_foto`, `fotos.fotografia` | Sesión por fecha con un registro por ángulo | Captura (3 ángulos), Galería, Comparación antes y después |
| `citas.cita` | Citas y revaloraciones | Agenda, próxima revaloración en la Lista de pacientes |
| `bitacora.registro` | Quién consultó, agregó o modificó qué, y en qué módulo | Bitácora de cambios |

## Reglas
- Los pacientes y su expediente no se borran (`ON DELETE RESTRICT`, NOM-004); se dan de baja con `activo = false`.
- Las firmas y las fotos se guardan como archivos en `UPLOADS_DIR`; la base de datos solo guarda la ruta.
- `fotos` no guarda una sesión si `consentimientos` no tiene una autorización con `tipo='fotografia'` para ese paciente (se valida en el servicio).
- Próxima revaloración: la `citas.cita` más cercana con `tipo='revaloracion'`, `estado='programada'` y `fecha_hora > now()`.
