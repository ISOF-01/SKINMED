import { useRef } from 'react'
import { Link, Navigate, Outlet, useLocation } from 'react-router'
import { Calendar, House, List, LogOut, ShieldCheck, UserRound, UserRoundCog, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { backend } from '@/lib/backend'
import { sesion } from '@/lib/sesion'
import { borrarTodosLosBorradores } from '@/features/expediente/borrador'
import { useAsync } from '@/lib/useAsync'
import { cn, iniciales } from '@/lib/utils'

type Seccion = 'inicio' | 'pacientes' | 'citas' | 'bitacora' | 'usuarios' | 'perfil'

/** Sección activa según la ruta. Fotos, consentimientos y consultas se abren desde el paciente: cuentan como Pacientes. */
function seccionActiva(ruta: string): Seccion | null {
  if (ruta === '/') return 'inicio'
  if (ruta.startsWith('/citas')) return 'citas'
  if (ruta.startsWith('/bitacora')) return 'bitacora'
  if (ruta.startsWith('/usuarios')) return 'usuarios'
  if (ruta.startsWith('/perfil')) return 'perfil'
  if (ruta.startsWith('/pacientes')) return 'pacientes'
  return null
}

/** Solo para el administrador: crear y administrar las cuentas del sistema. */
const USUARIOS = { clave: 'usuarios' as Seccion, to: '/usuarios', label: 'Usuarios', Icono: ShieldCheck }

/** Secciones del expediente clínico: solo para cuentas con cédula profesional (el backend responde 403 sin ella). */
const CLINICAS: Seccion[] = ['inicio', 'pacientes', 'citas']

const MENU: { clave: Seccion; to: string; label: string; Icono: LucideIcon }[] = [
  { clave: 'inicio', to: '/', label: 'Inicio', Icono: House },
  { clave: 'pacientes', to: '/pacientes', label: 'Pacientes', Icono: UserRound },
  { clave: 'citas', to: '/citas', label: 'Citas', Icono: Calendar },
  { clave: 'bitacora', to: '/bitacora', label: 'Bitácora', Icono: List },
]

/**
 * Elemento del menú (Figma: "Elemento de riel" en tablet y "Elemento de menú" en escritorio).
 * Menos de 1280 px: riel de 88 px con icono arriba y texto abajo (72 × 65 px).
 * 1280 px o más: menú de 240 px con icono y texto en línea.
 */
const itemCls = (activo: boolean) =>
  cn(
    'flex flex-col items-center gap-1 rounded-md px-1 py-2 text-sm no-underline',
    'xl:flex-row xl:gap-3 xl:rounded-lg xl:px-3 xl:py-2.5',
    activo
      ? 'bg-blanco/12 font-semibold xl:border-l-[3px] xl:border-rosa-500'
      : 'opacity-80 hover:bg-blanco/8 hover:opacity-100',
  )

/**
 * Cierra la sesión: borra el token y los borradores, y recarga en /login para que no quede en memoria
 * nada del médico anterior (pacientes en caché, listas cargadas).
 */
function cerrarSesion() {
  sesion.cerrar()
  borrarTodosLosBorradores()
  window.location.replace('/login')
}

export function Layout() {
  const { pathname } = useLocation()
  const activa = seccionActiva(pathname)
  const confirmarSalida = useRef<HTMLDialogElement>(null)
  const medico = useAsync(() => backend.auth.yo(), [])
  // Sin cédula (p. ej. una cuenta solo de administración) no se entra al expediente: NOM-004.
  const sinExpediente = medico.status === 'ok' && !medico.data.cedula_profesional?.trim()
  const esAdmin = medico.status === 'ok' && medico.data.rol === 'admin'
  const menu = [...MENU.filter((m) => !sinExpediente || !CLINICAS.includes(m.clave)), ...(esAdmin ? [USUARIOS] : [])]

  return (
    <div className="app">
      {/* Teléfono (menos de 640 px): barra de arriba con el logo y la salida; el menú va abajo. */}
      <header className="sticky top-0 z-30 flex h-14 flex-none items-center justify-between bg-gris-700 pl-4 pr-1 text-blanco sm:hidden">
        <span className="font-display text-lg font-bold">
          SKIN<span className="text-rosa-500">MED</span>
        </span>
        <button
          type="button"
          onClick={() => confirmarSalida.current?.showModal()}
          aria-label="Cerrar sesión"
          className="flex size-12 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-blanco hover:bg-blanco/8"
        >
          <LogOut className="size-5" aria-hidden />
        </button>
      </header>

      <nav
        className="sticky top-0 hidden h-dvh w-[88px] flex-none flex-col gap-1 bg-gris-700 px-2 py-4 text-blanco sm:flex xl:w-60 xl:px-4 xl:py-6"
        aria-label="Menú principal"
      >
        <div className="pb-4 text-center font-display text-sm font-bold xl:pb-5 xl:pl-3 xl:text-left xl:text-xl">
          SKIN<span className="text-rosa-500">MED</span>
        </div>
        {menu.map(({ clave, to, label, Icono }) => {
          const activo = activa === clave
          return (
            <Link key={clave} to={to} aria-current={activo ? 'page' : undefined} className={itemCls(activo)}>
              <Icono className="size-6 shrink-0 xl:size-5" aria-hidden />
              {label}
            </Link>
          )
        })}

        <div className="mt-auto flex flex-col gap-3">
          {/* Mi cuenta: en el riel, ícono y texto; desde 1280 px, el nombre y la especialidad del médico. */}
          <Link
            to="/perfil"
            aria-current={activa === 'perfil' ? 'page' : undefined}
            aria-label="Mi cuenta"
            className={cn(itemCls(activa === 'perfil'), 'xl:hidden')}
          >
            <UserRoundCog className="size-6 shrink-0" aria-hidden />
            Cuenta
          </Link>
          <Link
            to="/perfil"
            aria-current={activa === 'perfil' ? 'page' : undefined}
            title="Mi cuenta"
            className={cn(
              'hidden items-center gap-2.5 rounded-lg py-2 pl-3 pr-2 text-blanco no-underline xl:flex',
              activa === 'perfil' ? 'bg-blanco/12' : 'hover:bg-blanco/8',
            )}
          >
            <span
              aria-hidden
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-rosa-100 text-sm font-semibold text-rosa-700"
            >
              {medico.status === 'ok' ? iniciales(medico.data.nombre) : ''}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{medico.status === 'ok' ? medico.data.nombre : ' '}</p>
              <p className="truncate text-xs text-gris-300">
                {medico.status === 'ok' ? (medico.data.rol === 'admin' ? 'Administrador' : medico.data.especialidad) : ' '}
              </p>
            </div>
          </Link>
          {/* Al pie del menú (en Figma, "Bloquear"): cierra la sesión del médico en este dispositivo. */}
          <button
            type="button"
            onClick={() => confirmarSalida.current?.showModal()}
            className={cn(itemCls(false), 'cursor-pointer border-0 bg-transparent text-center text-blanco')}
          >
            <LogOut className="size-6 shrink-0 xl:size-5" aria-hidden />
            Cerrar sesión
          </button>
        </div>
      </nav>
      <main className="contenido min-w-0">
        {sinExpediente && activa && CLINICAS.includes(activa) ? <Navigate to={esAdmin ? '/usuarios' : '/perfil'} replace /> : <Outlet />}
      </main>

      {/* Teléfono: menú fijo abajo, al alcance del pulgar. */}
      <nav
        aria-label="Menú principal"
        className="fixed inset-x-0 bottom-0 z-30 flex bg-gris-700 px-1 pb-[env(safe-area-inset-bottom)] text-blanco sm:hidden"
      >
        {[...menu, { clave: 'perfil' as Seccion, to: '/perfil', label: 'Cuenta', Icono: UserRoundCog }].map(({ clave, to, label, Icono }) => {
          const activo = activa === clave
          return (
            <Link
              key={clave}
              to={to}
              aria-current={activo ? 'page' : undefined}
              className={cn(
                'flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] text-blanco no-underline',
                activo ? 'font-semibold text-rosa-100' : 'opacity-80',
              )}
            >
              <span className={cn('flex h-7 w-12 items-center justify-center rounded-full', activo && 'bg-blanco/15')}>
                <Icono className="size-5" aria-hidden />
              </span>
              <span className="max-w-full truncate">{label}</span>
            </Link>
          )
        })}
      </nav>

      <dialog
        ref={confirmarSalida}
        aria-labelledby="salir-titulo"
        className="m-auto w-[400px] max-w-[calc(100%-48px)] rounded-lg bg-blanco text-gris-900 backdrop:bg-gris-900/25"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      >
        <div className="flex flex-col gap-2 p-6">
          <p id="salir-titulo" className="font-display text-lg font-semibold">
            ¿Cerrar sesión?
          </p>
          <p className="text-sm text-gris-700">
            Para volver a entrar necesitarás tu correo y contraseña. Las notas de consulta que no hayas guardado se perderán.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={() => confirmarSalida.current?.close()}>
              Cancelar
            </Button>
            <Button onClick={cerrarSesion}>
              <LogOut aria-hidden /> Cerrar sesión
            </Button>
          </div>
        </div>
      </dialog>
    </div>
  )
}
