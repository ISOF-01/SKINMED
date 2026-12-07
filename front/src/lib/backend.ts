/**
 * Un método por endpoint del backend, con los tipos del backend (lib/esquemas.ts).
 * Las pantallas llaman a estos métodos; no se usa `fetch` directo ni se traducen datos.
 * Rutas: back/docs/api/openapi.json (o http://localhost:8000/docs con el backend corriendo).
 */
import { api } from './api'
import type {
  Angulo,
  AntecedentesCapturaIn,
  Cita,
  CitaIn,
  CitaUpdate,
  Consentimiento,
  ConsentimientoIn,
  EventoBitacora,
  Fotografia,
  HistoriaClinica,
  HistoriaIn,
  HistoriaVersion,
  LoginIn,
  Nota,
  NotaIn,
  Paciente,
  PacienteIn,
  PacienteListItem,
  PacienteUpdate,
  RecordatoriosConfigOut,
  RecordatoriosOut,
  SesionFoto,
  SesionFotoIn,
  TokenOut,
  Usuario,
  UsuarioAdminUpdate,
  UsuarioNuevo,
  UsuarioUpdate,
} from './esquemas'

/** Arma "?a=1&b=2" omitiendo los valores vacíos. */
function consulta(params: Record<string, string | number | boolean | null | undefined>): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
  const texto = q.toString()
  return texto ? `?${texto}` : ''
}

/**
 * Último paciente que se cargó, por id. Las pestañas del expediente lo usan para dibujar el encabezado
 * mientras cargan su contenido: al cambiar de pestaña solo cambia el contenido, no toda la pantalla.
 * Se actualiza con cada lectura o edición; nunca se usa para guardar.
 */
const pacientesVistos = new Map<number, Paciente>()
function recordar(p: Paciente): Paciente {
  pacientesVistos.set(p.id, p)
  return p
}
export const pacienteEnCache = (id: number): Paciente | undefined => pacientesVistos.get(id)

export const backend = {
  auth: {
    login: (datos: LoginIn) => api.post<TokenOut>('/auth/login', datos),
    /** Médico con sesión iniciada. */
    yo: () => api.get<Usuario>('/auth/me'),
    /** 403 si la contraseña no es la del médico con sesión. */
    verificarContrasena: (contraseña: string) => api.post<{ valida: boolean }>('/auth/verificar-contrasena', { contraseña }),
  },

  usuarios: {
    ver: (id: number) => api.get<Usuario>(`/usuarios/${id}`),
    /** Solo el propio perfil. Incluye `contraseña` para cambiarla. */
    editar: (id: number, cambios: UsuarioUpdate) => api.patch<Usuario>(`/usuarios/${id}`, cambios),
  },
  /** Solo para el administrador (rol 'admin'): 403 para los demás. */
  admin: {
    usuarios: () => api.get<Usuario[]>('/admin/usuarios'),
    crear: (datos: UsuarioNuevo) => api.post<Usuario>('/admin/usuarios', datos),
    editar: (id: number, cambios: UsuarioAdminUpdate) => api.patch<Usuario>(`/admin/usuarios/${id}`, cambios),
  },

  pacientes: {
    /** `activo`: true = activos (por defecto en el backend), false = dados de baja. */
    listar: (filtros: { q?: string; activo?: boolean; limit?: number; offset?: number } = {}) =>
      api.get<PacienteListItem[]>(`/pacientes${consulta(filtros)}`),
    ver: (id: number) => api.get<Paciente>(`/pacientes/${id}`).then(recordar),
    crear: (datos: PacienteIn) => api.post<Paciente>('/pacientes', datos),
    /** `activo: false` da de baja (nunca se borra). */
    editar: (id: number, cambios: PacienteUpdate) => api.patch<Paciente>(`/pacientes/${id}`, cambios).then(recordar),
  },

  historiaClinica: {
    /** 404 si el paciente todavía no tiene historia clínica. */
    ver: (pacienteId: number) => api.get<HistoriaClinica>(`/pacientes/${pacienteId}/historia-clinica`),
    crear: (pacienteId: number, datos: HistoriaIn) =>
      api.post<HistoriaClinica>(`/pacientes/${pacienteId}/historia-clinica`, datos),
    editar: (pacienteId: number, datos: HistoriaIn) =>
      api.patch<HistoriaClinica>(`/pacientes/${pacienteId}/historia-clinica`, datos),
    /** Cómo estaba antes de cada cambio (la más reciente primero): `datos` es la copia completa. */
    versiones: (pacienteId: number) => api.get<HistoriaVersion[]>(`/pacientes/${pacienteId}/historia-clinica/versiones`),
    /** Las dos hojas del formato en papel, llenas con lo guardado. */
    pdf: (pacienteId: number) => api.blob(`/pacientes/${pacienteId}/historia-clinica/pdf`),
  },

  notas: {
    /** Notas de evolución (consultas) del paciente, de la más reciente a la más antigua. */
    listar: (pacienteId: number) => api.get<Nota[]>(`/pacientes/${pacienteId}/notas`),
    ver: (id: number) => api.get<Nota>(`/notas/${id}`),
    /** Las notas no se editan: una corrección es una nota nueva con `corrige_nota_id`. */
    crear: (pacienteId: number, datos: NotaIn) => api.post<Nota>(`/pacientes/${pacienteId}/notas`, datos),
  },

  consentimientos: {
    listar: (pacienteId: number) => api.get<Consentimiento[]>(`/pacientes/${pacienteId}/consentimientos`),
    crear: (pacienteId: number, datos: ConsentimientoIn) =>
      api.post<Consentimiento>(`/pacientes/${pacienteId}/consentimientos`, datos),
    /** PNG de la firma (`firma_url` del consentimiento). Solo con sesión iniciada. */
    firma: (consentimiento: Consentimiento) => api.blob(consentimiento.firma_url),
    /** PNG de la firma de un testigo (`testigos[n].firma_url`). */
    firmaTestigo: (firmaUrl: string) => api.blob(firmaUrl),
    /** PDF de la carta con el formato de la carta en papel (`pdf_url`). */
    pdf: (consentimiento: Consentimiento) => api.blob(consentimiento.pdf_url),
  },

  fotos: {
    /** Sesiones con sus fotos, de la más antigua a la más nueva. */
    sesiones: (pacienteId: number) => api.get<SesionFoto[]>(`/pacientes/${pacienteId}/sesiones-foto`),
    /** 403 si el paciente no autorizó fotografías. */
    crearSesion: (pacienteId: number, datos: SesionFotoIn) =>
      api.post<SesionFoto>(`/pacientes/${pacienteId}/sesiones-foto`, datos),
    /** Una foto por ángulo en cada sesión (409 si se repite). */
    subir: (sesionId: number, angulo: Angulo, archivo: Blob) => {
      const datos = new FormData()
      datos.append('angulo', angulo)
      datos.append('archivo', archivo, `${angulo}.jpg`)
      return api.post<Fotografia>(`/sesiones-foto/${sesionId}/fotografias`, datos)
    },
    /** Imagen (`archivo_url` de la foto). Solo con sesión iniciada; queda en la bitácora. */
    imagen: (foto: Fotografia) => api.blob(foto.archivo_url),
  },

  citas: {
    listar: (filtros: { desde?: string; hasta?: string; paciente_id?: number; estado?: string; limit?: number; offset?: number } = {}) =>
      api.get<Cita[]>(`/citas${consulta(filtros)}`),
    revaloracionesPendientes: () => api.get<Cita[]>('/citas/revaloraciones-pendientes'),
    crear: (datos: CitaIn) => api.post<Cita>('/citas', datos),
    editar: (id: number, cambios: CitaUpdate) => api.patch<Cita>(`/citas/${id}`, cambios),
    /** Manda (o reenvía) por Gmail el recordatorio de una cita. 409 si el paciente no tiene correo; 503 si Gmail no está configurado. */
    enviarRecordatorio: (id: number) => api.post<Cita>(`/citas/${id}/recordatorio`),
    /** Manda los recordatorios pendientes de las próximas 24 h (el backend también lo hace solo cada 15 min). */
    enviarRecordatorios: () => api.post<RecordatoriosOut>('/citas/recordatorios/enviar'),
    /** Si Gmail está configurado. Los recordatorios son opcionales: sin Gmail la Agenda no los ofrece. */
    recordatoriosConfiguracion: () => api.get<RecordatoriosConfigOut>('/citas/recordatorios/configuracion'),
  },

  bitacora: {
    listar: (filtros: {
      paciente_id?: number
      usuario_id?: number
      accion?: 'consulta' | 'alta' | 'modificacion'
      desde?: string
      hasta?: string
      limit?: number
      offset?: number
    } = {}) => api.get<EventoBitacora[]>(`/bitacora${consulta(filtros)}`),
  },

  captura: {
    /** El médico entrega la tablet al paciente. */
    iniciar: (pacienteId: number) =>
      api.post<{ sesion_id: string; paciente: Paciente }>(`/captura/sesiones/${pacienteId}/iniciar`),
    guardarFicha: (sesionId: string, ficha: PacienteUpdate) =>
      api.put<Paciente>(`/captura/sesiones/${sesionId}/ficha`, ficha).then(recordar),
    /** Paso 2: antecedentes que contesta el paciente; se guardan en su historia clínica (la crea si no existe). */
    guardarAntecedentes: (sesionId: string, antecedentes: AntecedentesCapturaIn) =>
      api.put<HistoriaClinica>(`/captura/sesiones/${sesionId}/antecedentes`, antecedentes),
    /** El médico recupera la tablet con su contraseña (403 si es incorrecta). */
    finalizar: (sesionId: string, contraseña: string) =>
      api.post<unknown>(`/captura/sesiones/${sesionId}/finalizar`, { contraseña }),
  },
}
