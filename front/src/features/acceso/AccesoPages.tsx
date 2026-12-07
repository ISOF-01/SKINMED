import { useRef, useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { ApiError, mensajeDeError } from '@/lib/api'
import { backend } from '@/lib/backend'
import { sesion } from '@/lib/sesion'
import { sesionCaptura } from '@/features/captura/sesionCaptura'
import { Camera, ClipboardList, Columns2, type LucideIcon } from 'lucide-react'
import logo from '@/assets/logo-skinmed.png'
import emblema from '@/assets/emblema-skinmed.png'

const PUNTOS: { Icono: LucideIcon; texto: string }[] = [
  { Icono: ClipboardList, texto: 'Historia clínica, consultas y consentimientos firmados' },
  { Icono: Camera, texto: 'Fotos de frente y perfiles desde la tablet' },
  { Icono: Columns2, texto: 'Comparación del antes y el después' },
]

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
  const destino = destinoSeguro(params.get('siguiente'))
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  // Mientras entra, la navegación la decide entrar() (el administrador va a Usuarios, no a destino).
  const entrando = useRef(false)

  if (sesion.iniciada() && !entrando.current) return <Navigate to={destino} replace />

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
      // Una cuenta sin cédula (administración) no entra al expediente: va directo a su pantalla, sin que el
      // Inicio del médico alcance a pedir datos clínicos que el backend le negaría. El login ya trae el usuario.
      const { usuario } = respuesta
      const sinExpediente = !usuario.cedula_profesional?.trim()
      const a = sinExpediente && destino === '/' ? (usuario.rol === 'admin' ? '/usuarios' : '/perfil') : destino
      entrando.current = true
      sesion.guardar(respuesta.access_token)
      navigate(a, { replace: true })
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
      <Card className="grid w-full max-w-md overflow-hidden p-0 landscape:max-w-4xl landscape:grid-cols-[1.05fr_1fr]">
        {/* Panel de marca: solo en horizontal; en vertical el logo va arriba del formulario. */}
        <div className="relative hidden overflow-hidden bg-linear-to-br from-rosa-50 via-blanco to-azul-50 p-10 landscape:flex landscape:flex-col landscape:justify-between">
          <img
            src={emblema}
            alt=""
            aria-hidden
            className="pointer-events-none absolute -right-16 -bottom-16 size-56 opacity-[0.06]"
          />
          <img src={logo} alt="SKINMED · Forever Spa Los Mochis" className="relative w-64" />
          <div className="relative space-y-6">
            <div>
              <p className="font-display text-2xl font-semibold leading-snug">Expediente clínico y fotografías antes y después.</p>
              <p className="mt-2 text-sm text-gris-700">
                Los datos de cada paciente, sus tratamientos y su evolución, en un solo lugar y con apego a la NOM-004.
              </p>
            </div>
            <ul className="space-y-3 text-sm">
              {PUNTOS.map(({ Icono, texto }) => (
                <li key={texto} className="flex items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-blanco shadow-sm">
                    <Icono className="size-4 text-rosa-700" aria-hidden />
                  </span>
                  {texto}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="space-y-6 p-8 sm:p-10">
          <div className="space-y-1 text-center landscape:text-left">
            <img src={logo} alt="SKINMED · Forever Spa Los Mochis" className="mx-auto mb-6 w-56 landscape:hidden" />
            <h1 className="font-display text-2xl font-semibold">Inicio de sesión</h1>
            <p className="text-sm text-gris-500">Entra con tu correo y contraseña.</p>
          </div>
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
          <p className="text-center text-sm text-gris-500">
            ¿No tienes cuenta? Pídela al administrador del consultorio.
          </p>
        </div>
      </Card>
    </main>
  )
}

/**
 * Envuelve las rutas que piden sesión: sin token, manda al inicio de sesión.
 * Durante el modo captura (el paciente tiene la tablet con la sesión del médico abierta), cualquier otra
 * pantalla regresa a la captura, aunque se escriba la dirección a mano: solo se sale con la contraseña.
 */
export function RequiereSesion({ children }: { children: React.ReactNode }) {
  const { pathname, search } = useLocation()
  if (!sesion.iniciada()) return <Navigate to={`/login?siguiente=${encodeURIComponent(pathname + search)}`} replace />
  const captura = sesionCaptura.rutasActivas()
  if (captura && !captura.some((ruta) => pathname === ruta || pathname.startsWith(`${ruta}/`)))
    return <Navigate to={captura[0]} replace />
  return children
}
