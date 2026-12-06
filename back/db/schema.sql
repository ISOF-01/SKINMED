-- SKINMED: clinical files and photographic evidence (NOM-004)
-- PostgreSQL 14+. Run on an empty database: psql -d skinmed -f db/schema.sql

-- Doctors (the only users who log in)
CREATE TABLE usuarios (
    id                  INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre              VARCHAR(150) NOT NULL,
    correo              VARCHAR(150) NOT NULL UNIQUE,
    password_hash       VARCHAR(255) NOT NULL,
    cedula_profesional  VARCHAR(20),
    especialidad        VARCHAR(100) NOT NULL DEFAULT 'Dermatología',
    activo              BOOLEAN      NOT NULL DEFAULT TRUE,
    creado_en           TIMESTAMPTZ  NOT NULL DEFAULT now(),
    -- 'admin': ve todo como médico y además administra las cuentas del sistema
    rol                 VARCHAR(20)  NOT NULL DEFAULT 'medico' CONSTRAINT usuarios_rol_check CHECK (rol IN ('medico', 'admin')),
    -- goes inside every token: raising it (password change, deactivation) invalidates older sessions
    version_sesion      INTEGER      NOT NULL DEFAULT 0
);

CREATE SEQUENCE pacientes_folio_seq;

CREATE TABLE pacientes (
    id                INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    folio             VARCHAR(12)  NOT NULL UNIQUE
                      DEFAULT ('PAC-' || lpad(nextval('pacientes_folio_seq')::text, 6, '0')),
    fecha_registro    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    nombre            VARCHAR(100) NOT NULL,
    apellidos         VARCHAR(150) NOT NULL,
    fecha_nacimiento  DATE,
    sexo              CHAR(1) CHECK (sexo IN ('F', 'M', 'O')),
    telefono          VARCHAR(20),
    correo            VARCHAR(150),
    domicilio         TEXT,
    ocupacion         VARCHAR(100),
    estado_civil      VARCHAR(30),
    contacto_emergencia VARCHAR(200),
    alergias          TEXT,
    escolaridad       VARCHAR(50),
    lugar_nacimiento  VARCHAR(150),
    entidad           VARCHAR(100),
    grupo_sanguineo   VARCHAR(3) CHECK (grupo_sanguineo IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
    activo            BOOLEAN      NOT NULL DEFAULT TRUE
);
CREATE INDEX ix_pacientes_nombre ON pacientes (apellidos, nombre);

-- NOM-004 clinical history: one per patient
CREATE TABLE historias_clinicas (
    id                                INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    paciente_id                       INTEGER NOT NULL UNIQUE REFERENCES pacientes (id) ON DELETE RESTRICT,
    medico_id                         INTEGER NOT NULL REFERENCES usuarios (id),
    fecha                             TIMESTAMPTZ NOT NULL DEFAULT now(),
    antecedentes_heredofamiliares     TEXT,
    antecedentes_patologicos          TEXT,
    antecedentes_no_patologicos       TEXT,
    antecedentes_gineco_obstetricos   TEXT,
    -- Formato en papel: preguntas Sí/No con detalle. JSONB validado por los modelos de app/schemas.py
    heredofamiliares                  JSONB,
    patologicos                       JSONB,
    no_patologicos                    JSONB,
    gineco_obstetricos                JSONB,
    padecimiento_actual               TEXT,
    peso_kg                           NUMERIC(5, 2),
    talla_cm                          NUMERIC(5, 1),
    presion_arterial                  VARCHAR(10),
    presion_arterial_derecha          VARCHAR(10),
    presion_arterial_izquierda        VARCHAR(10),
    frecuencia_cardiaca               SMALLINT,
    frecuencia_respiratoria           SMALLINT,
    temperatura_c                     NUMERIC(4, 1),
    fototipo                          VARCHAR(3) CHECK (fototipo IN ('I', 'II', 'III', 'IV', 'V', 'VI')),
    tipo_piel                         VARCHAR(10) CHECK (tipo_piel IN ('normal', 'seca', 'grasa', 'mixta', 'sensible')),
    exploracion_fisica                TEXT,
    exploracion_sistemas              JSONB,
    diagnostico                       TEXT,
    plan_tratamiento                  TEXT,
    pronostico                        VARCHAR(10) CHECK (pronostico IN ('bueno', 'reservado', 'malo'))
);

-- How the clinical history looked BEFORE each change (full copy in `datos`): nothing recorded is lost (NOM-004)
CREATE TABLE historias_clinicas_versiones (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    historia_id  INTEGER NOT NULL REFERENCES historias_clinicas (id) ON DELETE RESTRICT,
    paciente_id  INTEGER NOT NULL REFERENCES pacientes (id) ON DELETE RESTRICT,
    usuario_id   INTEGER NOT NULL REFERENCES usuarios (id),
    fecha        TIMESTAMPTZ NOT NULL DEFAULT now(),
    campos       JSONB NOT NULL,
    datos        JSONB NOT NULL
);
CREATE INDEX ix_historias_versiones_paciente ON historias_clinicas_versiones (paciente_id, fecha);

-- Evolution notes: never edited; a correction is a new note pointing to the one it corrects
CREATE TABLE notas_evolucion (
    id                   INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    paciente_id          INTEGER NOT NULL REFERENCES pacientes (id) ON DELETE RESTRICT,
    medico_id            INTEGER NOT NULL REFERENCES usuarios (id),
    fecha                TIMESTAMPTZ NOT NULL DEFAULT now(),
    motivo               TEXT,  -- motivo de consulta (NOM-004); la API lo exige, las notas anteriores no lo tienen
    evolucion            TEXT NOT NULL,
    presion_arterial     VARCHAR(10),
    frecuencia_cardiaca  SMALLINT,
    temperatura_c        NUMERIC(4, 1),
    peso_kg              NUMERIC(5, 2),
    diagnostico          TEXT,
    plan                 TEXT,
    corrige_nota_id      INTEGER REFERENCES notas_evolucion (id)
);
CREATE INDEX ix_notas_paciente_fecha ON notas_evolucion (paciente_id, fecha);

CREATE TABLE procedimientos (
    id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nota_id        INTEGER NOT NULL REFERENCES notas_evolucion (id) ON DELETE RESTRICT,
    zona           VARCHAR(100) NOT NULL,
    producto       VARCHAR(150) NOT NULL,
    cantidad       NUMERIC(8, 2) NOT NULL CHECK (cantidad > 0),
    unidad         VARCHAR(20) NOT NULL,
    observaciones  TEXT
);
CREATE INDEX ix_procedimientos_nota ON procedimientos (nota_id);

-- Signed letters: one per treatment, the photo authorization ('fotografia') and the patient's
-- declaration that the ficha is true ('ficha', signed in the tablet)
CREATE TABLE consentimientos (
    id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    paciente_id  INTEGER NOT NULL REFERENCES pacientes (id) ON DELETE RESTRICT,
    medico_id    INTEGER NOT NULL REFERENCES usuarios (id),
    tipo         VARCHAR(20) NOT NULL CONSTRAINT consentimientos_tipo_check CHECK (tipo IN ('tratamiento', 'fotografia', 'ficha')),
    tratamiento  VARCHAR(150),
    respuesta    VARCHAR(10) CHECK (respuesta IN ('acepta', 'rechaza')),
    texto_carta  TEXT NOT NULL,
    firma_ruta   VARCHAR(255) NOT NULL,  -- signature PNG lives in file storage
    fecha_firma  TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Copia del médico al firmar: la carta conserva el nombre y la cédula aunque después cambien en su perfil
    medico_nombre        VARCHAR(150) NOT NULL,
    medico_cedula        VARCHAR(20),
    lugar                VARCHAR(150),
    testigo1_nombre      VARCHAR(150),
    testigo1_firma_ruta  VARCHAR(255),
    testigo2_nombre      VARCHAR(150),
    testigo2_firma_ruta  VARCHAR(255),
    CONSTRAINT consentimientos_check CHECK (tipo <> 'tratamiento' OR tratamiento IS NOT NULL),
    CONSTRAINT ck_consentimientos_respuesta_foto CHECK (tipo <> 'fotografia' OR respuesta IS NOT NULL),
    CONSTRAINT ck_consentimientos_testigo1 CHECK ((testigo1_nombre IS NULL) = (testigo1_firma_ruta IS NULL)),
    CONSTRAINT ck_consentimientos_testigo2 CHECK ((testigo2_nombre IS NULL) = (testigo2_firma_ruta IS NULL))
);
CREATE INDEX ix_consentimientos_paciente ON consentimientos (paciente_id, tipo);

CREATE TABLE sesiones_foto (
    id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    paciente_id  INTEGER NOT NULL REFERENCES pacientes (id) ON DELETE RESTRICT,
    medico_id    INTEGER NOT NULL REFERENCES usuarios (id),
    nota_id      INTEGER REFERENCES notas_evolucion (id),
    fecha        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_sesiones_paciente_fecha ON sesiones_foto (paciente_id, fecha);

CREATE TABLE fotografias (
    id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sesion_id     INTEGER NOT NULL REFERENCES sesiones_foto (id) ON DELETE RESTRICT,
    angulo        VARCHAR(20) NOT NULL CHECK (angulo IN ('frente', 'perfil_derecho', 'perfil_izquierdo')),
    ruta_archivo  VARCHAR(255) NOT NULL,
    creado_en     TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (sesion_id, angulo)
);

CREATE TABLE citas (
    id                    INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    paciente_id           INTEGER NOT NULL REFERENCES pacientes (id) ON DELETE RESTRICT,
    medico_id             INTEGER NOT NULL REFERENCES usuarios (id),
    fecha_hora            TIMESTAMPTZ NOT NULL,
    tipo                  VARCHAR(20) NOT NULL CHECK (tipo IN ('consulta', 'revaloracion')),
    estado                VARCHAR(20) NOT NULL DEFAULT 'programada'
                          CHECK (estado IN ('programada', 'atendida', 'cancelada')),
    recordatorio_enviado  BOOLEAN NOT NULL DEFAULT FALSE,
    notas                 TEXT
);
CREATE INDEX ix_citas_fecha ON citas (fecha_hora);
CREATE INDEX ix_citas_paciente ON citas (paciente_id, fecha_hora);

-- Log of who viewed, added or changed what
CREATE TABLE bitacora (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id   INTEGER NOT NULL REFERENCES usuarios (id),
    paciente_id  INTEGER REFERENCES pacientes (id) ON DELETE RESTRICT,
    accion       VARCHAR(20) NOT NULL CHECK (accion IN ('consulta', 'alta', 'modificacion')),
    tabla        VARCHAR(50) NOT NULL,
    registro_id  INTEGER,
    detalle      JSONB,
    fecha        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_bitacora_paciente_fecha ON bitacora (paciente_id, fecha);
