-- Esquema de SKINMED (PostgreSQL 16).
-- Cada módulo es dueño de sus tablas: un esquema por módulo (pacientes.paciente, fotos.sesion_foto...).
-- Las llaves foráneas entre esquemas se dejan para que la base de datos cuide la integridad;
-- el código de un módulo no consulta las tablas de otro, le pide los datos a su servicio.
-- Diagrama entidad-relación: ../der.md

CREATE SCHEMA IF NOT EXISTS usuarios;
CREATE SCHEMA IF NOT EXISTS pacientes;
CREATE SCHEMA IF NOT EXISTS expediente;
CREATE SCHEMA IF NOT EXISTS consultas;
CREATE SCHEMA IF NOT EXISTS captura;
CREATE SCHEMA IF NOT EXISTS consentimientos;
CREATE SCHEMA IF NOT EXISTS fotos;
CREATE SCHEMA IF NOT EXISTS citas;
CREATE SCHEMA IF NOT EXISTS bitacora;

-- usuarios: médicos (los únicos que inician sesión)
CREATE TABLE usuarios.usuario (
    id                  INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre              VARCHAR(150) NOT NULL,
    correo              VARCHAR(150) NOT NULL UNIQUE,
    password_hash       VARCHAR(255) NOT NULL,
    cedula_profesional  VARCHAR(20),
    activo              BOOLEAN      NOT NULL DEFAULT TRUE,
    creado_en           TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- pacientes: folio automático EXP-<año>-<consecutivo>
CREATE SEQUENCE pacientes.folio_seq;

CREATE TABLE pacientes.paciente (
    id                INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    folio             VARCHAR(20)  NOT NULL UNIQUE
                      DEFAULT ('EXP-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('pacientes.folio_seq')::text, 4, '0')),
    fecha_registro    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    nombre            VARCHAR(100) NOT NULL,
    apellidos         VARCHAR(150) NOT NULL,
    fecha_nacimiento  DATE,
    sexo              CHAR(1) CHECK (sexo IN ('F', 'M', 'O')),
    telefono          VARCHAR(20),
    correo            VARCHAR(150),
    domicilio         TEXT,
    ocupacion         VARCHAR(100),
    alergias          TEXT,
    activo            BOOLEAN      NOT NULL DEFAULT TRUE  -- no se borran (NOM-004), se dan de baja
);
CREATE INDEX ix_paciente_nombre ON pacientes.paciente (apellidos, nombre);

-- expediente: historia clínica (una por paciente) y notas de evolución
CREATE TABLE expediente.historia_clinica (
    id                                INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    paciente_id                       INTEGER NOT NULL UNIQUE REFERENCES pacientes.paciente (id) ON DELETE RESTRICT,
    medico_id                         INTEGER NOT NULL REFERENCES usuarios.usuario (id),
    fecha                             TIMESTAMPTZ NOT NULL DEFAULT now(),
    antecedentes_heredofamiliares     TEXT,
    antecedentes_patologicos          TEXT,
    antecedentes_no_patologicos       TEXT,
    antecedentes_gineco_obstetricos   TEXT,
    padecimiento_actual               TEXT,
    peso_kg                           NUMERIC(5, 2),
    talla_cm                          NUMERIC(5, 1),
    presion_arterial                  VARCHAR(10),
    frecuencia_cardiaca               SMALLINT,
    frecuencia_respiratoria           SMALLINT,
    temperatura_c                     NUMERIC(4, 1),
    exploracion_fisica                TEXT,
    diagnostico                       TEXT,
    plan_tratamiento                  TEXT,
    pronostico                        TEXT
);

-- Las notas no se editan: una corrección es una nota nueva que apunta a la que corrige
CREATE TABLE expediente.nota_evolucion (
    id                   INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    paciente_id          INTEGER NOT NULL REFERENCES pacientes.paciente (id) ON DELETE RESTRICT,
    medico_id            INTEGER NOT NULL REFERENCES usuarios.usuario (id),
    fecha                TIMESTAMPTZ NOT NULL DEFAULT now(),
    evolucion            TEXT NOT NULL,
    presion_arterial     VARCHAR(10),
    frecuencia_cardiaca  SMALLINT,
    temperatura_c        NUMERIC(4, 1),
    peso_kg              NUMERIC(5, 2),
    diagnostico          TEXT,
    plan                 TEXT,
    corrige_nota_id      INTEGER REFERENCES expediente.nota_evolucion (id)
);
CREATE INDEX ix_nota_paciente_fecha ON expediente.nota_evolucion (paciente_id, fecha);

-- consultas: una consulta con uno o varios procedimientos (zona, producto, cantidad)
CREATE TABLE consultas.consulta (
    id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    paciente_id  INTEGER NOT NULL REFERENCES pacientes.paciente (id) ON DELETE RESTRICT,
    medico_id    INTEGER NOT NULL REFERENCES usuarios.usuario (id),
    nota_id      INTEGER REFERENCES expediente.nota_evolucion (id),
    fecha        TIMESTAMPTZ NOT NULL DEFAULT now(),
    motivo       TEXT
);
CREATE INDEX ix_consulta_paciente_fecha ON consultas.consulta (paciente_id, fecha);

CREATE TABLE consultas.procedimiento (
    id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    consulta_id    INTEGER NOT NULL REFERENCES consultas.consulta (id) ON DELETE RESTRICT,
    zona           VARCHAR(100) NOT NULL,
    producto       VARCHAR(150) NOT NULL,
    cantidad       NUMERIC(8, 2) NOT NULL CHECK (cantidad > 0),
    unidad         VARCHAR(20) NOT NULL,
    observaciones  TEXT
);
CREATE INDEX ix_procedimiento_consulta ON consultas.procedimiento (consulta_id);

-- captura: el paciente llena su ficha en la tablet; se cierra con la contraseña del médico
CREATE TABLE captura.sesion_captura (
    id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    paciente_id    INTEGER NOT NULL REFERENCES pacientes.paciente (id) ON DELETE RESTRICT,
    medico_id      INTEGER NOT NULL REFERENCES usuarios.usuario (id),
    iniciada_en    TIMESTAMPTZ NOT NULL DEFAULT now(),
    finalizada_en  TIMESTAMPTZ,
    CHECK (finalizada_en IS NULL OR finalizada_en >= iniciada_en)
);

-- consentimientos: una carta por tratamiento y la autorización de fotos ('fotografia')
CREATE TABLE consentimientos.consentimiento (
    id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    paciente_id  INTEGER NOT NULL REFERENCES pacientes.paciente (id) ON DELETE RESTRICT,
    medico_id    INTEGER NOT NULL REFERENCES usuarios.usuario (id),
    tipo         VARCHAR(20) NOT NULL CHECK (tipo IN ('tratamiento', 'fotografia')),
    tratamiento  VARCHAR(150),
    texto_carta  TEXT NOT NULL,
    firma_ruta   VARCHAR(255) NOT NULL,  -- la imagen de la firma va en UPLOADS_DIR
    fecha_firma  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (tipo = 'fotografia' OR tratamiento IS NOT NULL)
);
CREATE INDEX ix_consentimiento_paciente ON consentimientos.consentimiento (paciente_id, tipo);

-- fotos: sesiones con hasta 3 ángulos, uno de cada uno
CREATE TABLE fotos.sesion_foto (
    id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    paciente_id  INTEGER NOT NULL REFERENCES pacientes.paciente (id) ON DELETE RESTRICT,
    medico_id    INTEGER NOT NULL REFERENCES usuarios.usuario (id),
    consulta_id  INTEGER REFERENCES consultas.consulta (id),
    fecha        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_sesion_foto_paciente_fecha ON fotos.sesion_foto (paciente_id, fecha);

CREATE TABLE fotos.fotografia (
    id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sesion_id     INTEGER NOT NULL REFERENCES fotos.sesion_foto (id) ON DELETE RESTRICT,
    angulo        VARCHAR(20) NOT NULL CHECK (angulo IN ('frente', 'perfil_derecho', 'perfil_izquierdo')),
    ruta_archivo  VARCHAR(255) NOT NULL,  -- el archivo va en UPLOADS_DIR
    creado_en     TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (sesion_id, angulo)
);

-- citas: consultas y revaloraciones
CREATE TABLE citas.cita (
    id                    INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    paciente_id           INTEGER NOT NULL REFERENCES pacientes.paciente (id) ON DELETE RESTRICT,
    medico_id             INTEGER NOT NULL REFERENCES usuarios.usuario (id),
    fecha_hora            TIMESTAMPTZ NOT NULL,
    tipo                  VARCHAR(20) NOT NULL CHECK (tipo IN ('consulta', 'revaloracion')),
    estado                VARCHAR(20) NOT NULL DEFAULT 'programada'
                          CHECK (estado IN ('programada', 'atendida', 'cancelada')),
    recordatorio_enviado  BOOLEAN NOT NULL DEFAULT FALSE,
    notas                 TEXT
);
CREATE INDEX ix_cita_fecha ON citas.cita (fecha_hora);
CREATE INDEX ix_cita_paciente ON citas.cita (paciente_id, fecha_hora);

-- bitacora: quién consultó, agregó o modificó qué
CREATE TABLE bitacora.registro (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id   INTEGER NOT NULL REFERENCES usuarios.usuario (id),
    paciente_id  INTEGER REFERENCES pacientes.paciente (id) ON DELETE RESTRICT,
    accion       VARCHAR(20) NOT NULL CHECK (accion IN ('consulta', 'alta', 'modificacion')),
    modulo       VARCHAR(30) NOT NULL,
    tabla        VARCHAR(50) NOT NULL,
    registro_id  INTEGER,
    detalle      JSONB,
    fecha        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_bitacora_paciente_fecha ON bitacora.registro (paciente_id, fecha);
