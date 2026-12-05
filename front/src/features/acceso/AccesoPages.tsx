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
      <Card className="grid w-full max-w-md overflow-hidden p-0 landscape:max-w-4xl landscape:grid-cols-2">
        {/* Panel de marca: solo en horizontal, en vertical el logo va arriba del formulario. */}
        <div className="hidden flex-col justify-between bg-rosa-50 p-10 landscape:flex">
          <p className="font-display text-3xl font-bold">
            SKIN<span className="text-rosa-700">MED</span>
          </p>
          <div>
            <p className="font-display text-2xl font-semibold leading-snug">Expediente clínico y fotografías antes y después.</p>
            <p className="mt-2 text-sm text-gris-700">Los datos de cada paciente, sus tratamientos y su evolución, en un solo lugar y con apego a la NOM-004.</p>
          </div>
        </div>

        <div className="space-y-6 p-8 sm:p-10">
          <div className="space-y-1 landscape:text-left text-center">
            <p className="font-display text-2xl font-bold landscape:hidden">
              SKIN<span className="text-rosa-700">MED</span>
            </p>
            <h1 className="font-display text-2xl font-semibold">Inicio de sesión</h1>
            <p className="text-sm text-gris-500">Entra con tu correo y contraseña.</p>
          </div>
          {registrado && !error && (
            <Callout tipo="exito" titulo="Cuenta creada">Ya puedes iniciar sesión con tu correo y contraseña.</Callout>
          )}
          {params.get('vencida') && !error && (
            <Callout tipo="aviso" titulo="Tu sesión terminó">Vuelve a iniciar sesión para continuar.</Callout>
          )}
          <form onSubmit={entrar} className="space-y-5">
            <fieldset disabled={enviando} className="space-y-4">
              <Field label="Correo" requerido>
                <Input name="correo" type="email" autoComplete="username" required autoFocus className="h-12 text-base" />
              </Field>
              <Field label="Contraseña" requerido>
                <Input name="contraseña" type="password" autoComplete="current-password" required className="h-12 text-base" />
              </Field>
            </fieldset>
            {error && (
              <p role="alert" className="rounded-md border-l-4 border-error bg-error-bg px-3 py-2 text-sm text-error">
                {error}
              </p>
            )}
            <Button type="submit" className="h-12 w-full text-base" disabled={enviando}>
              {enviando ? 'Entrando…' : 'Entrar'}
            </Button>
          </form>
          <p className="text-center text-sm text-gris-700">
            ¿No tienes cuenta?{' '}
            <Link to="/registro" className="font-semibold text-azul-600 underline">
              Regístrate
            </Link>
          </p>
        </div>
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
