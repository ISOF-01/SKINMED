import { useState, type FormEvent } from 'react'
import { CircleCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { backend } from '@/lib/backend'
import { ApiError } from '@/lib/api'
import type { Usuario } from '@/lib/esquemas'
import { iniciales } from '@/lib/utils'
import { MarcoCaptura, PieBloqueo } from './MarcoCaptura'

/** "¡Gracias!" al terminar las firmas (Figma 210:1842): el paciente regresa la tablet. */
export function Gracias({ nombre, detalle, folio, onEntregar }: { nombre: string; detalle: string; folio: string; onEntregar: () => void }) {
  return (
    <MarcoCaptura paso={3} pie={<PieBloqueo texto="La tablet sigue bloqueada hasta que tu médico escriba su contraseña" />}>
      <div className="flex min-h-full items-center justify-center py-6">
        <Card className="flex w-full max-w-lg flex-col items-center gap-3 p-10 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-exito-bg">
            <CircleCheck className="size-8 text-exito" aria-hidden />
          </span>
          <h1 className="font-display text-3xl font-semibold">¡Gracias, {nombre}!</h1>
          <p className="text-gris-700">{detalle} Ahora entrega la tablet a tu médico.</p>
          <p className="font-mono text-sm text-gris-500">{folio}</p>
          <Button className="mt-3 h-14 px-8 text-base" onClick={onEntregar}>
            Entregar al médico
          </Button>
        </Card>
      </div>
    </MarcoCaptura>
  )
}

/**
 * El médico recupera la tablet con su contraseña (Figma 210:1884 y 210:1914).
 * 403 → "Contraseña incorrecta" sin salir del modo captura.
 */
export function Salida({
  sesionId,
  medico,
  onRegresar,
  onSalir,
}: {
  /** null = paciente nuevo que todavía no guarda datos: solo se verifica la contraseña. */
  sesionId: string | null
  medico: Usuario
  onRegresar: () => void
  onSalir: () => void
}) {
  const [contrasena, setContrasena] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (!contrasena || enviando) return
    setEnviando(true)
    setError(null)
    try {
      if (sesionId) await backend.captura.finalizar(sesionId, contrasena)
      else await backend.auth.verificarContrasena(contrasena)
      onSalir()
    } catch (err) {
      setContrasena('')
      setError(
        err instanceof ApiError && err.status === 403
          ? 'Contraseña incorrecta. Inténtalo de nuevo.'
          : `No se pudo salir. ${err instanceof Error ? err.message : 'Intenta de nuevo.'}`,
      )
      setEnviando(false)
    }
  }

  return (
    <MarcoCaptura paso={null} pie={<PieBloqueo texto="Solo el médico que activó el modo captura puede salir" />}>
      <div className="flex min-h-full items-center justify-center py-6">
        <Card className="w-full max-w-md p-8">
          <div className="flex items-center justify-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-rosa-100 text-sm font-semibold text-rosa-700">
              {iniciales(medico.nombre)}
            </span>
            <div>
              <p className="text-sm font-semibold">{medico.nombre}</p>
              {medico.cedula_profesional && <p className="text-xs text-gris-500">Céd. Prof. {medico.cedula_profesional}</p>}
            </div>
          </div>
          <h1 className="mt-5 text-center font-display text-2xl font-semibold">Regresar al sistema</h1>
          <p className="mt-1 text-center text-sm text-gris-700">Escribe tu contraseña para salir del modo captura.</p>
          <form onSubmit={enviar} className="mt-5 flex flex-col gap-4">
            <div>
              <Label htmlFor="contrasena-salida">Contraseña</Label>
              <Input
                id="contrasena-salida"
                type="password"
                autoComplete="current-password"
                autoFocus
                value={contrasena}
                invalid={error !== null}
                aria-describedby={error ? 'error-salida' : undefined}
                onChange={(e) => {
                  setContrasena(e.target.value)
                  setError(null)
                }}
              />
              {error && (
                <p id="error-salida" role="alert" className="mt-1.5 text-sm text-error">
                  {error}
                </p>
              )}
            </div>
            <Button type="submit" className="h-12" disabled={!contrasena || enviando}>
              {enviando ? 'Verificando…' : 'Volver al sistema'}
            </Button>
            <Button type="button" variant="ghost" onClick={onRegresar} disabled={enviando}>
              Regresar a la pantalla anterior
            </Button>
          </form>
        </Card>
      </div>
    </MarcoCaptura>
  )
}
