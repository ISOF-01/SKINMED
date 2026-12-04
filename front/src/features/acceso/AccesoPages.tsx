import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { ApiError, mensajeDeError } from '@/lib/api'
import { backend } from '@/lib/backend'
import { sesion } from '@/lib/sesion'

/** Solo se aceptan rutas internas como destino después de iniciar sesión. */
const destinoSeguro = (siguiente: string | null) =>
  siguiente && siguiente.startsWith('/') && !siguiente.startsWith('//') ? siguiente : '/'

/**
 * Inicio de sesión (POST /auth/login). Figma todavía no tiene diseño de esta pantalla:
 * usa los componentes y tokens de la guía de estilos. Responsable del diseño: Irasema Adianez.
 */
export function LoginPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const registrado = Boolean((useLocation().state as { registroExitoso?: boolean } | null)?.registroExitoso)
  const destino = destinoSeguro(params.get('siguiente'))
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  if (sesion.iniciada()) return <Navigate to={destino} replace />

  async function entrar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const datos = new FormData(event.currentTarget)
    setEnviando(true)
    setError('')
    try {
      const respuesta = await backend.auth.login({
        correo: String(datos.get('correo')).trim(),
        contraseña: String(datos.get('contraseña')),
      })
      sesion.guardar(respuesta.access_token)
      navigate(destino, { replace: true })
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 401
          ? 'Correo o contraseña incorrectos.'
          : mensajeDeError(err, 'No se pudo iniciar sesión. Revisa tu conexión e inténtalo de nuevo.'),
      )
    } finally {
      setEnviando(false)
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-gris-50 p-6">
      <Card className="w-full max-w-md space-y-6 p-8">
        <div className="space-y-1 text-center">
          <p className="font-display text-2xl font-bold">
            SKIN<span className="text-rosa-500">MED</span>
          </p>
          <h1 className="font-display text-xl font-semibold">Inicio de sesión</h1>
        </div>
        {registrado && !error && (
          <Callout tipo="exito" titulo="Cuenta creada">Ya puedes iniciar sesión con tu correo y contraseña.</Callout>
        )}
        {params.get('vencida') && !error && (
          <Callout tipo="aviso" titulo="Tu sesión terminó">Vuelve a iniciar sesión para continuar.</Callout>
        )}
        <form onSubmit={entrar} className="space-y-4">
          <fieldset disabled={enviando} className="space-y-4">
            <Field label="Correo" requerido>
              <Input name="correo" type="email" autoComplete="username" required autoFocus />
            </Field>
            <Field label="Contraseña" requerido>
              <Input name="contraseña" type="password" autoComplete="current-password" required />
            </Field>
          </fieldset>
          {error && (
            <p role="alert" className="text-sm text-error">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={enviando}>
            {enviando ? 'Entrando…' : 'Entrar'}
          </Button>
        </form>
        <p className="text-center text-sm text-gris-700">
          ¿No tienes cuenta? <Link to="/registro" className="text-azul-600 underline">Regístrate</Link>
        </p>
      </Card>
    </main>
  )
}

/** Envuelve las rutas que piden sesión: sin token, manda al inicio de sesión. */
export function RequiereSesion({ children }: { children: React.ReactNode }) {
  const siguiente = window.location.pathname + window.location.search
  if (!sesion.iniciada()) return <Navigate to={`/login?siguiente=${encodeURIComponent(siguiente)}`} replace />
  return children
}
