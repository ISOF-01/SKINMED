import { useEffect, useRef } from 'react'
import { NavLink, useLocation } from 'react-router'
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
 * En vertical (768 px) y en teléfono se desplaza horizontalmente si no caben; la pestaña activa siempre queda a la vista.
 */
export function ExpedienteTabs({ pacienteId }: { pacienteId: number }) {
  const barra = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  useEffect(() => {
    const nav = barra.current
    const activa = nav?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!nav || !activa) return
    // Centra la pestaña activa sin mover la página (scrollIntoView también desplazaría en vertical).
    const izquierda = activa.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft
    nav.scrollLeft = izquierda - (nav.clientWidth - activa.offsetWidth) / 2
  }, [pathname])

  return (
    <nav
      ref={barra}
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
