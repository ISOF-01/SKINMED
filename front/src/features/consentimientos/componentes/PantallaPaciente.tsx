import type { ReactNode } from 'react'
import { useBloquearAtras } from '@/features/captura/sesionCaptura'

/** Marco del modo paciente: pantalla completa, sin menú; encabezado y botones siempre visibles. */
export function PantallaPaciente({ paso, children, acciones }: { paso: string; children: ReactNode; acciones: ReactNode }) {
  // El paciente tiene la tablet: "Atrás" no debe regresar al expediente (issue #28).
  useBloquearAtras()
  return (
    <div className="flex h-dvh flex-col bg-gris-50">
      <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-gris-100 bg-blanco px-6">
        <span className="font-display text-lg font-bold">
          SKIN<span className="text-rosa-700">MED</span>
        </span>
        <span className="text-sm text-gris-700">
          {paso}
        </span>
      </header>
      <main className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] gap-4 p-6 landscape:grid-cols-[minmax(0,1fr)_360px] landscape:grid-rows-[minmax(0,1fr)]">
        {children}
      </main>
      <footer className="flex shrink-0 justify-end gap-4 border-t border-gris-100 bg-blanco px-6 py-4">
        {acciones}
      </footer>
    </div>
  )
}
