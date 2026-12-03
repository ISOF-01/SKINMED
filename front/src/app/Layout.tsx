import { Link, Outlet, matchPath, useLocation } from 'react-router'
import { expedienteApi } from '@/features/expediente/api'
import { useAsync } from '@/lib/useAsync'
import { cn } from '@/lib/utils'

type Seccion = 'inicio' | 'pacientes' | 'citas' | 'procedimientos'

/** Sección activa según la ruta. Fotos y consentimientos se abren desde el paciente, así que cuentan como Pacientes. */
function seccionActiva(ruta: string): Seccion | null {
  if (ruta === '/') return 'inicio'
  if (ruta.startsWith('/citas')) return 'citas'
  if (matchPath('/pacientes/:id/consultas/*', ruta)) return 'procedimientos'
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

export function Layout() {
  const { pathname } = useLocation()
  const activa = seccionActiva(pathname)
  // Las secciones de un paciente llevan al paciente que se está viendo; sin uno, a la lista para elegirlo.
  const pacienteId = matchPath('/pacientes/:id/*', pathname)?.params.id
  const medico = useAsync(() => expedienteApi.medicoActual(), [])
  const aPaciente = (sub: string) => (pacienteId && pacienteId !== 'nuevo' ? `/pacientes/${pacienteId}${sub}` : '/pacientes')

  const menu: { clave: Seccion; to: string; label: string }[] = [
    { clave: 'inicio', to: '/', label: 'Inicio' },
    { clave: 'pacientes', to: '/pacientes', label: 'Pacientes' },
    { clave: 'citas', to: '/citas', label: 'Citas' },
    { clave: 'procedimientos', to: aPaciente(''), label: 'Procedimientos' },
  ]

  return (
    <div className="app">
      <nav
        className="sticky top-0 flex h-dvh w-60 flex-none flex-col gap-1 bg-gris-700 px-4 py-6 text-blanco"
        aria-label="Menú principal"
      >
        <div className="pb-5 pl-3 font-display text-xl font-bold">
          SKIN<span className="text-rosa-500">MED</span>
        </div>
        {menu.map((m) => {
          const activo = activa === m.clave
          return (
            <Link
              key={m.clave}
              to={m.to}
              aria-current={activo ? 'page' : undefined}
              className={cn(
                'rounded-lg px-3 py-2.5 text-sm no-underline',
                activo
                  ? 'border-l-[3px] border-rosa-500 bg-blanco/12 font-semibold'
                  : 'opacity-80 hover:bg-blanco/8 hover:opacity-100',
              )}
            >
              {m.label}
            </Link>
          )
        })}
        <div className="mt-auto flex items-center gap-2.5 pl-3">
          <span
            aria-hidden
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-rosa-100 text-sm font-semibold text-rosa-700"
          >
            {medico.status === 'ok' ? iniciales(medico.data.nombre) : ''}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{medico.status === 'ok' ? medico.data.nombre : ' '}</p>
            <p className="text-xs text-gris-300">Dermatología</p>
          </div>
        </div>
      </nav>
      <main className="contenido min-w-0">
        <Outlet />
      </main>
    </div>
  )
}
