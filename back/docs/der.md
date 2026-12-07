# SKINMED: Diagrama entidad-relación

```mermaid
erDiagram
    usuarios ||--o{ historias_clinicas : elabora
    usuarios ||--o{ notas_evolucion : escribe
    usuarios ||--o{ consentimientos : recaba
    usuarios ||--o{ sesiones_foto : toma
    usuarios ||--o{ citas : atiende
    usuarios ||--o{ bitacora : genera

    pacientes ||--o| historias_clinicas : tiene
    pacientes ||--o{ notas_evolucion : tiene
    pacientes ||--o{ consentimientos : firma
    pacientes ||--o{ sesiones_foto : tiene
    pacientes ||--o{ citas : agenda
    pacientes ||--o{ bitacora : "registra cambios de"

    notas_evolucion ||--o{ procedimientos : incluye
    notas_evolucion |o--o{ notas_evolucion : corrige
    notas_evolucion |o--o{ sesiones_foto : documenta
    sesiones_foto ||--|{ fotografias : contiene

    usuarios {
        int id PK
        varchar nombre
        varchar correo UK
        varchar password_hash
        varchar cedula_profesional
        varchar especialidad
        bool activo
        timestamptz creado_en
        varchar rol "medico | admin"
    }
    pacientes {
        int id PK
        varchar folio UK "PAC-000001 automático"
        timestamptz fecha_registro
        varchar nombre
        varchar apellidos
        date fecha_nacimiento
        char sexo "F M O"
        varchar telefono
        varchar correo
        text domicilio
        varchar ocupacion
        varchar estado_civil
        varchar contacto_emergencia
        text alergias
        varchar escolaridad
        varchar lugar_nacimiento
        varchar entidad
        varchar grupo_sanguineo
        bool activo
    }
    historias_clinicas {
        int id PK
        int paciente_id FK,UK
        int medico_id FK
        timestamptz fecha
        text antecedentes_heredofamiliares
        text antecedentes_patologicos
        text antecedentes_no_patologicos
        text antecedentes_gineco_obstetricos
        jsonb heredofamiliares "Enfermedad por familiar (formato en papel)"
        jsonb patologicos "Sí/No + detalle"
        jsonb no_patologicos "Sí/No + detalle; drogas con fechas"
        jsonb gineco_obstetricos "FUM, embarazo, lactancia, G P C A"
        text padecimiento_actual
        numeric peso_kg
        numeric talla_cm
        varchar presion_arterial
        varchar presion_arterial_derecha
        varchar presion_arterial_izquierda
        smallint frecuencia_cardiaca
        smallint frecuencia_respiratoria
        numeric temperatura_c
        varchar fototipo "I a VI"
        varchar tipo_piel
        text exploracion_fisica
        jsonb exploracion_sistemas
        text diagnostico
        text plan_tratamiento
        varchar pronostico "bueno reservado malo"
    }
    notas_evolucion {
        int id PK
        int paciente_id FK
        int medico_id FK
        timestamptz fecha
        text motivo
        text evolucion
        varchar presion_arterial
        smallint frecuencia_cardiaca
        numeric temperatura_c
        numeric peso_kg
        text diagnostico
        text plan
        int corrige_nota_id FK
    }
    procedimientos {
        int id PK
        int nota_id FK
        varchar zona
        varchar producto
        numeric cantidad
        varchar unidad
        text observaciones
    }
    consentimientos {
        int id PK
        int paciente_id FK
        int medico_id FK
        varchar tipo "tratamiento fotografia"
        varchar tratamiento
        varchar respuesta "acepta rechaza"
        text texto_carta
        varchar firma_ruta
        timestamptz fecha_firma
        varchar medico_nombre "copia al firmar"
        varchar medico_cedula "copia al firmar"
        varchar lugar
        varchar testigo1_nombre
        varchar testigo1_firma_ruta
        varchar testigo2_nombre
        varchar testigo2_firma_ruta
    }
    sesiones_foto {
        int id PK
        int paciente_id FK
        int medico_id FK
        int nota_id FK
        timestamptz fecha
    }
    fotografias {
        int id PK
        int sesion_id FK
        varchar angulo "frente perfil_derecho perfil_izquierdo"
        varchar ruta_archivo
        timestamptz creado_en
    }
    citas {
        int id PK
        int paciente_id FK
        int medico_id FK
        timestamptz fecha_hora
        varchar tipo "consulta revaloracion"
        varchar estado "programada atendida cancelada"
        bool recordatorio_enviado
        text notas
    }
    bitacora {
        bigint id PK
        int usuario_id FK
        int paciente_id FK
        varchar accion "consulta alta modificacion"
        varchar tabla
        int registro_id
        jsonb detalle
        timestamptz fecha
    }
```

## Tablas y pantallas

| Tabla | Para qué sirve | Pantallas |
|---|---|---|
| usuarios | Médicos que entran al sistema; su nombre y cédula se imprimen en cada nota | Inicio de sesión, Usuarios (administrador), Perfil del médico, Salida del modo captura |
| pacientes | Datos generales; folio y fecha se generan solos | Alta de paciente, Lista de pacientes, Ficha del paciente por pasos |
| historias_clinicas | Apartados de la NOM-004 (una por paciente) | Historia clínica |
| notas_evolucion | Cada consulta. No se editan: una corrección es una nota nueva con `corrige_nota_id` | Nueva consulta, Vista del expediente |
| procedimientos | Varios por nota: zona, producto, cantidad | Nueva consulta y procedimientos |
| consentimientos | Cartas firmadas. `tipo='fotografia'` es la autorización de fotos | Consentimiento informado, Autorización de fotografías, Consentimientos firmados |
| sesiones_foto / fotografias | Una sesión por fecha con hasta 3 ángulos (uno de cada uno) | Captura de fotografías, Galería, Comparación antes y después |
| citas | Citas y revaloraciones | Agenda, "próxima revaloración" en Lista de pacientes |
| bitacora | Quién consultó, agregó o modificó qué | Bitácora de cambios |

## Reglas
- `usuarios.rol`: el administrador (`admin`) trabaja como médico y además crea, edita y desactiva cuentas (`/api/admin/usuarios`). Las cuentas no se borran: se desactivan.
- No se borran pacientes ni su expediente (`ON DELETE RESTRICT`; NOM-004 exige conservarlo). Para darlos de baja se usa `activo = false`.
- Las firmas y fotos se guardan como archivos; la base de datos solo guarda la ruta.
- La captura de fotos se bloquea salvo que el consentimiento `tipo='fotografia'` más reciente tenga `respuesta='acepta'`.
- Próxima revaloración: `SELECT min(fecha_hora) FROM citas WHERE paciente_id = ? AND tipo = 'revaloracion' AND estado = 'programada' AND fecha_hora > now()`.
