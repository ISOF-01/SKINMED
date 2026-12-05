import { Link, Outlet, useLocation, useNavigate } from 'react-router'
import { Calendar, House, List, Lock, UserRound, type LucideIcon } from 'lucide-react'
import { backend } from '@/lib/backend'
import { sesion } from '@/lib/sesion'
import { borrarTodosLosBorradores } from '@/features/expediente/borrador'
import { useAsync } from '@/lib/useAsync'
import { cn } from '@/lib/utils'

type Seccion = 'inicio' | 'pacientes' | 'citas' | 'bitacora'

/**
 * Especialidad que se muestra bajo el nombre del médico.
 * Texto fijo: el backend no la guarda (GET /auth/me no la manda).
 */
const ESPECIALIDAD = 'Dermatología'

/** Sección activa según la ruta. Fotos, consentimientos y consultas se abren desde el paciente: cuentan como Pacientes. */
function seccionActiva(ruta: string): Seccion | null {
  if (ruta === '/') return 'inicio'
  if (ruta.startsWith('/citas')) return 'citas'
  if (ruta.startsWith('/bitacora')) return 'bitacora'
  if (ruta.startsWith('/pacientes')) return 'pacientes'
  return null
}

const iniciales = (nombre: string) =>
  nombre
    .replace(/^(dr|dra)\.?\s+/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')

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

export function Layout() {
  const { pathname } = useLocation()
  const activa = seccionActiva(pathname)
  const navigate = useNavigate()
  const medico = useAsync(() => backend.auth.yo(), [])

  return (
    <div className="app">
      <nav
        className="sticky top-0 flex h-dvh w-[88px] flex-none flex-col gap-1 bg-gris-700 px-2 py-4 text-blanco xl:w-60 xl:px-4 xl:py-6"
        aria-label="Menú principal"
      >
        <div className="pb-4 text-center font-display text-sm font-bold xl:pb-5 xl:pl-3 xl:text-left xl:text-xl">
          SKIN<span className="text-rosa-500">MED</span>
        </div>
        {MENU.map(({ clave, to, label, Icono }) => {
          const activo = activa === clave
          return (
            <Link key={clave} to={to} aria-current={activo ? 'page' : undefined} className={itemCls(activo)}>
              <Icono className="size-6 shrink-0 xl:size-5" aria-hidden />
              {label}
            </Link>
          )
        })}

        <div className="mt-auto flex flex-col gap-3">
          <div className="hidden items-center gap-2.5 pl-3 xl:flex">
            <span
              aria-hidden
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-rosa-100 text-sm font-semibold text-rosa-700"
            >
              {medico.status === 'ok' ? iniciales(medico.data.nombre) : ''}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{medico.status === 'ok' ? medico.data.nombre : ' '}</p>
              <p className="text-xs text-gris-300">{ESPECIALIDAD}</p>
            </div>
          </div>
          {/* Figma: "Bloquear" al pie, para cuando el médico deja la tablet. Cierra la sesión. */}
          <button
            type="button"
            onClick={() => {
              sesion.cerrar()
              borrarTodosLosBorradores()
              navigate('/login', { replace: true })
            }}
            className={cn(itemCls(false), 'cursor-pointer border-0 bg-transparent text-blanco')}
          >
            <Lock className="size-6 shrink-0 xl:size-5" aria-hidden />
            Bloquear
          </button>
        </div>
      </nav>
      <main className="contenido min-w-0">
        <Outlet />
      </main>
    </div>
  )
}
