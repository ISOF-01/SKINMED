/**
 * Datos que viajan entre el frontend y el backend: son EXACTAMENTE los schemas del backend.
 *
 * Se generan de back/docs/api/openapi.json (`npm run esquema`), que a su vez sale del código
 * del backend (`python -m scripts.exportar_openapi`). No se escriben a mano ni se traducen:
 * si falta un dato, se agrega en el backend y se vuelve a generar.
 */
import type { components } from './esquema'

type S = components['schemas']

// Acceso y médicos
export type LoginIn = S['LoginIn']
export type TokenOut = S['TokenOut']
export type Usuario = S['UsuarioOut']
export type UsuarioUpdate = S['UsuarioUpdate']
export type UsuarioNuevo = S['UsuarioNuevo']
export type UsuarioAdminUpdate = S['UsuarioAdminUpdate']
export type Rol = Usuario['rol']
export type MedicoResumen = S['MedicoResumen']

// Pacientes
export type Paciente = S['PacienteOut']
export type PacienteListItem = S['PacienteListItem']
export type PacienteIn = S['PacienteIn']
export type PacienteUpdate = S['PacienteUpdate']

// Expediente clínico
export type HistoriaClinica = S['HistoriaOut']
export type HistoriaIn = S['HistoriaIn']
export type HistoriaVersion = S['HistoriaVersionOut']
export type AntecedentesCapturaIn = S['AntecedentesCapturaIn']
export type Heredofamiliar = S['Heredofamiliar']
export type Familiar = NonNullable<Heredofamiliar['familiares']>[number]
export type Antecedente = S['Antecedente']
export type Patologicos = S['Patologicos']
export type NoPatologicos = S['NoPatologicos']
export type GinecoObstetricos = S['GinecoObstetricos']
export type ExploracionSistemas = S['ExploracionSistemas']
export type Nota = S['NotaOut']
export type NotaIn = S['NotaIn']
export type Procedimiento = S['ProcedimientoOut']
export type ProcedimientoIn = S['ProcedimientoIn']

// Consentimientos y fotografías
export type Consentimiento = S['ConsentimientoOut']
export type ConsentimientoIn = S['ConsentimientoIn']
export type SesionFoto = S['SesionFotoOut']
export type SesionFotoIn = S['SesionFotoIn']
export type Fotografia = S['FotografiaOut']

// Citas y bitácora
export type Cita = S['CitaOut']
export type CitaIn = S['CitaIn']
export type CitaUpdate = S['CitaUpdate']
export type RecordatoriosOut = S['RecordatoriosOut']
export type RecordatoriosConfigOut = S['RecordatoriosConfigOut']
export type EventoBitacora = S['BitacoraOut']

/** Valores que el backend acepta (back/app/schemas.py). */
export type Angulo = S['Body_subir_foto_api_sesiones_foto__sesion_id__fotografias_post']['angulo']
export type TipoConsentimiento = ConsentimientoIn['tipo']
export type RespuestaConsentimiento = NonNullable<ConsentimientoIn['respuesta']>
export type TipoCita = CitaIn['tipo']
