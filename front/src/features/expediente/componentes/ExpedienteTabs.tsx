import { NavLink } from 'react-router'
import { cn } from '@/lib/utils'

const TABS = [
  { slug: '', label: 'Resumen' },
  { slug: 'historia-clinica', label: 'Historia clínica' },
  { slug: 'consultas', label: 'Consultas' },
  { slug: 'fotos', label: 'Fotos' },
  { slug: 'consentimientos', label: 'Consentimientos' },
  { slug: 'historial', label: 'Actividad' },
]

/**
 * Pestañas del expediente como rutas (cada pestaña es enlazable).
 * "Barra de pestañas" de Figma (Componentes v2, 162:653): 6 pestañas, padding 16 px y 4 px entre ellas.
 * En vertical (768 px) se desplaza horizontalmente si no caben.
 */
export function ExpedienteTabs({ pacienteId }: { pacienteId: number }) {
  return (
    <nav
      aria-label="Secciones del expediente"
      className="mt-6 flex gap-1 overflow-x-auto border-b border-gris-100"
    >
      {TABS.map((t) => (
        <NavLink
          key={t.slug}
          end={t.slug === ''}
          to={`/pacientes/${pacienteId}${t.slug ? `/${t.slug}` : ''}`}
          className={({ isActive }) =>
            cn(
              '-mb-px flex min-h-11 items-center whitespace-nowrap border-b-2 border-transparent px-4 py-3 text-sm font-medium text-gris-700 hover:text-azul-600',
              isActive && 'border-azul-600 font-semibold text-azul-600',
            )
          }
        >
          {t.label}
        </NavLink>
      ))}
    </nav>
  )
}
