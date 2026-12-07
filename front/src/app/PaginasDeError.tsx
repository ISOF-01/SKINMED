import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

function Aviso({ titulo, texto, recargar }: { titulo: string; texto: string; recargar?: boolean }) {
  return (
    <div className="flex min-h-[60dvh] items-center justify-center p-6">
      <Card className="w-full max-w-md p-8 text-center">
        <h1 className="font-display text-2xl font-semibold">{titulo}</h1>
        <p className="mt-2 text-gris-700">{texto}</p>
        <div className="mt-6 flex justify-center gap-3">
          {recargar && (
            <Button variant="outline" onClick={() => window.location.reload()}>
              Volver a intentar
            </Button>
          )}
          <Button asChild>
            <Link to="/">Ir al inicio</Link>
          </Button>
        </div>
      </Card>
    </div>
  )
}

/** Dirección que no existe (enlace viejo o mal escrito). Se muestra dentro del menú del sistema. */
export function NoEncontradaPage() {
  return <Aviso titulo="Página no encontrada" texto="La dirección no existe o cambió. Regresa al inicio para seguir trabajando." />
}

/**
 * Error inesperado al mostrar una pantalla. Sustituye la pantalla de desarrollo de React Router.
 * En modo captura, "Ir al inicio" regresa a la captura: RequiereSesion no deja salir sin la contraseña.
 */
export function ErrorDePantalla() {
  const error = useRouteError()
  if (isRouteErrorResponse(error) && error.status === 404) return <NoEncontradaPage />
  console.error(error)
  return <Aviso titulo="Algo salió mal" texto="No se pudo mostrar esta pantalla. Vuelve a intentarlo; si sigue pasando, avisa al administrador." recargar />
}
