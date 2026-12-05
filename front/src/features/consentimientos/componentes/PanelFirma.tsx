import { useEffect, useRef, type PointerEvent } from 'react'
import { Button } from '@/components/ui/button'
import { cn, formatFecha, formatHora } from '@/lib/utils'
import type { Firma } from '../tipos'

// Resolución fija: al girar la tablet cambia el tamaño en pantalla, pero el trazo no se borra.
const ANCHO = 624
const ALTO = 300
const LARGO_MINIMO = 60 // evita aceptar un toque o un punto como firma

/** Guía: componente "Firma digital". El trazo solo cuenta cuando el paciente lo confirma. */
export function PanelFirma({
  titulo = 'Firma del paciente',
  documento,
  firmante,
  firma,
  onChange,
  bloqueado = false,
}: {
  /** Quién firma: "Firma del paciente", "Firma del testigo 1"… */
  titulo?: string
  documento: string
  firmante: string
  firma: Firma
  onChange: (f: Firma) => void
  bloqueado?: boolean
}) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  const trazo = useRef<{ puntero: number; x: number; y: number } | null>(null)
  const largo = useRef(0)
  const confirmada = firma.estado === 'confirmada'
  const puedeDibujar = !confirmada && !bloqueado

  // Si la pantalla reinicia la firma (por ejemplo, al cambiar la respuesta), se limpia el lienzo.
  useEffect(() => {
    if (firma.estado === 'vacia') {
      lienzo.current?.getContext('2d')?.clearRect(0, 0, ANCHO, ALTO)
      largo.current = 0
      trazo.current = null
    }
  }, [firma])

  const punto = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - r.left) * ANCHO) / r.width, y: ((e.clientY - r.top) * ALTO) / r.height }
  }

  const empezar = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!puedeDibujar || trazo.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    trazo.current = { puntero: e.pointerId, ...punto(e) }
  }

  const mover = (e: PointerEvent<HTMLCanvasElement>) => {
    const previo = trazo.current
    const ctx = lienzo.current?.getContext('2d')
    if (!puedeDibujar || !previo || previo.puntero !== e.pointerId || !ctx) return
    const p = punto(e)
    // El canvas no entiende clases: toma el color del token de la guía desde su propio estilo.
    ctx.strokeStyle = getComputedStyle(e.currentTarget).color
    ctx.lineWidth = 5
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(previo.x, previo.y)
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
    largo.current += Math.hypot(p.x - previo.x, p.y - previo.y)
    trazo.current = { puntero: e.pointerId, ...p }
    if (firma.estado === 'vacia' && largo.current >= LARGO_MINIMO) onChange({ estado: 'trazo' })
  }

  const soltar = (e: PointerEvent<HTMLCanvasElement>) => {
    if (trazo.current?.puntero === e.pointerId) trazo.current = null
  }

  const borrar = () => {
    lienzo.current?.getContext('2d')?.clearRect(0, 0, ANCHO, ALTO)
    largo.current = 0
    onChange({ estado: 'vacia' })
  }

  const confirmar = () => {
    if (!lienzo.current) return
    onChange({
      estado: 'confirmada',
      imagen: lienzo.current.toDataURL('image/png'),
      confirmadaEn: new Date().toISOString(),
    })
  }

  const pie =
    firma.estado === 'confirmada'
      ? `${firmante} · ${formatFecha(firma.confirmadaEn)} ${formatHora(firma.confirmadaEn)}`
      : firma.estado === 'trazo'
        ? 'Firma sin confirmar'
        : 'Firma aquí con el dedo o el mouse'

  return (
    <div>
      <p className="text-sm font-semibold">{titulo}</p>
      <p className="mb-2 text-xs text-gris-500">{documento}</p>
      <div
        className={cn(
          'rounded-md border bg-gris-50',
          confirmada ? 'border-azul-600' : 'border-dashed border-gris-300',
        )}
      >
        <canvas
          ref={lienzo}
          width={ANCHO}
          height={ALTO}
          role="img"
          aria-label={`Área de firma. ${pie}`}
          className={cn('block aspect-[624/300] w-full touch-none text-gris-900', puedeDibujar && 'cursor-crosshair')}
          onPointerDown={empezar}
          onPointerMove={mover}
          onPointerUp={soltar}
          onPointerCancel={soltar}
        />
        <p className="mx-3 border-t border-gris-300 py-1.5 text-xs text-gris-700" aria-live="polite">
          {pie}
        </p>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-14 flex-1"
          onClick={borrar}
          disabled={bloqueado || firma.estado === 'vacia'}
        >
          Borrar firma
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-14 flex-1"
          onClick={confirmar}
          disabled={bloqueado || firma.estado !== 'trazo'}
        >
          Confirmar firma
        </Button>
      </div>
    </div>
  )
}
