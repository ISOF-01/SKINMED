import { createBrowserRouter, Outlet, ScrollRestoration } from 'react-router'
import { Layout } from './Layout'
import { ErrorDePantalla, NoEncontradaPage } from './PaginasDeError'
import { LoginPage, RequiereSesion } from '@/features/acceso/AccesoPages'
import { PanelPage } from '@/features/inicio/PanelPage'
import { ListaPacientesPage } from '@/features/pacientes/PacientesPages'
import { AltaPacientePage, EditarPacientePage } from '@/features/pacientes/AltaPacientePage'
import {
  ConsultasPage,
  ExpedientePage,
  HistoriaClinicaPage,
  HistorialPage,
  NuevaConsultaPage,
} from '@/features/expediente/ExpedientePages'
import { ModoCapturaPage, NuevoPacienteCapturaPage } from '@/features/captura/ModoCapturaPage'
import {
  AutorizacionFotosPage,
  ConsentimientoFirmaPage,
  ConsentimientosPage,
} from '@/features/consentimientos/ConsentimientosPages'
import { CapturaFotosPage, ComparacionPage, GaleriaPage } from '@/features/fotos/FotosPages'
import { AgendaPage } from '@/features/citas/AgendaPage'
import { BitacoraPage } from '@/features/bitacora/BitacoraPage'
import { PerfilPage } from '@/features/perfil/PerfilPage'
import { UsuariosPage } from '@/features/usuarios/UsuariosPage'

/**
 * Raíz de todas las pantallas: al abrir una pantalla nueva se empieza arriba (antes, después de guardar una
 * consulta el expediente se abría a media página); con "atrás" se regresa a donde se estaba.
 */
function Raiz() {
  return (
    <>
      <ScrollRestoration />
      <Outlet />
    </>
  )
}

export const router = createBrowserRouter([
  {
    element: <Raiz />,
    children: [
      { path: '/login', element: <LoginPage />, errorElement: <ErrorDePantalla /> },
      // Modo captura: pantalla completa, sin menú del sistema. /captura/nuevo = el paciente nuevo llena su ficha.
      { path: '/captura/nuevo', element: <RequiereSesion><NuevoPacienteCapturaPage /></RequiereSesion>, errorElement: <ErrorDePantalla /> },
      { path: '/captura/:pacienteId', element: <RequiereSesion><ModoCapturaPage /></RequiereSesion>, errorElement: <ErrorDePantalla /> },
      { path: '/captura/:pacienteId/consentimiento', element: <RequiereSesion><ConsentimientoFirmaPage /></RequiereSesion>, errorElement: <ErrorDePantalla /> },
      { path: '/captura/:pacienteId/autorizacion-fotos', element: <RequiereSesion><AutorizacionFotosPage /></RequiereSesion>, errorElement: <ErrorDePantalla /> },
      {
        path: '/',
        element: <RequiereSesion><Layout /></RequiereSesion>,
        errorElement: <ErrorDePantalla />,
        children: [
          { index: true, element: <PanelPage /> },
          { path: 'pacientes', element: <ListaPacientesPage /> },
          { path: 'pacientes/nuevo', element: <AltaPacientePage /> },
          { path: 'pacientes/:id', element: <ExpedientePage /> },
          { path: 'pacientes/:id/editar', element: <EditarPacientePage /> },
          { path: 'pacientes/:id/historia-clinica', element: <HistoriaClinicaPage /> },
          { path: 'pacientes/:id/consultas', element: <ConsultasPage /> },
          { path: 'pacientes/:id/consultas/nueva', element: <NuevaConsultaPage /> },
          { path: 'pacientes/:id/historial', element: <HistorialPage /> },
          { path: 'pacientes/:id/consentimientos', element: <ConsentimientosPage /> },
          { path: 'pacientes/:id/fotos', element: <GaleriaPage /> },
          { path: 'pacientes/:id/fotos/captura', element: <CapturaFotosPage /> },
          { path: 'pacientes/:id/fotos/comparar', element: <ComparacionPage /> },
          { path: 'citas', element: <AgendaPage /> },
          { path: 'bitacora', element: <BitacoraPage /> },
          { path: 'perfil', element: <PerfilPage /> },
          { path: 'usuarios', element: <UsuariosPage /> },
          { path: '*', element: <NoEncontradaPage /> },
        ],
      },
    ],
  },
])
