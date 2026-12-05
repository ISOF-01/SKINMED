import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardTitle } from '@/components/ui/card'
import { Callout } from '@/components/ui/callout'
import { Field } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { ApiError } from '@/lib/api'
import { useAsync } from '@/lib/useAsync'
import { backend } from '@/lib/backend'
import type { Usuario } from '@/lib/esquemas'
import { Esqueleto } from '@/components/ui/skeleton'
import { SkeletonFormulario } from '@/features/expediente/componentes/Estados'

const campos = [
  ['actual', 'Contraseña actual'],
  ['nueva', 'Nueva contraseña'],
  ['confirmacion', 'Confirmar nueva contraseña'],
] as const

export function PerfilPage() {
  const perfil = useAsync<Usuario>(backend.auth.yo, [])
  const [guardando, setGuardando] = useState(false)
  const [exito, setExito] = useState(false)
  const [error, setError] = useState('')

  async function actualizar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (perfil.status !== 'ok' || guardando || exito) return
    const formulario = event.currentTarget
    const datos = new FormData(formulario)
    const nueva = String(datos.get('nueva') ?? '')
    const actual = String(datos.get('actual') ?? '')
    setError('')
    if (nueva !== datos.get('confirmacion')) {
      setError('Las contraseñas nuevas deben coincidir.')
      return
    }
    setGuardando(true)
    try {
      // El backend comprueba la contraseña actual en la misma petición (403 si no coincide).
      await backend.usuarios.editar(perfil.data.id, { contraseña: nueva, contraseña_actual: actual })
      formulario.reset()
      setExito(true)
    } catch (fallo) {
      setError(fallo instanceof ApiError && fallo.status === 403
        ? 'La contraseña actual no es correcta.'
        : 'No se pudo actualizar la contraseña. Inténtalo de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  return <div className="space-y-6">
    <h1 className="text-3xl font-bold">Perfil del médico</h1>
    {perfil.status === 'loading' && (
      <Esqueleto texto="Cargando perfil…" className="space-y-6">
        <SkeletonFormulario campos={4} />
        <SkeletonFormulario campos={3} />
      </Esqueleto>
    )}
    {perfil.status === 'error' && <Callout tipo="aviso" titulo="No se pudo cargar el perfil" accion={<Button onClick={perfil.recargar}>Reintentar</Button>} />}
    {perfil.status === 'ok' && <>
      <Card className="space-y-4">
        <CardTitle>Datos profesionales</CardTitle>
        <div className="grid gap-4 lg:grid-cols-2">
          <Field label="Nombre completo"><Input readOnly value={perfil.data.nombre} /></Field>
          <Field label="Cédula profesional"><Input readOnly value={perfil.data.cedula_profesional ?? 'Sin registrar'} /></Field>
          <Field label="Especialidad"><Input readOnly value={perfil.data.especialidad} /></Field>
        </div>
        <p className="text-sm text-gris-700">Estos datos se imprimen en cada nota médica.</p>
      </Card>
      <Card className="space-y-4">
        <CardTitle>Cambiar contraseña</CardTitle>
        <form onSubmit={actualizar} onChange={() => { setExito(false); setError('') }} className="space-y-4">
          <fieldset disabled={guardando} className="grid gap-4 lg:grid-cols-3">
            {campos.map(([name, label]) => <Field key={name} label={label} requerido>
              <Input name={name} type="password" required minLength={name === 'actual' ? undefined : 8}
                maxLength={name === 'actual' ? undefined : 72} autoComplete={name === 'actual' ? 'current-password' : 'new-password'} />
            </Field>)}
          </fieldset>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={guardando || exito}>{guardando ? 'Actualizando…' : 'Actualizar contraseña'}</Button>
            {exito && <Callout tipo="exito" titulo="Contraseña actualizada" />}
          </div>
          {error && <p role="alert" className="text-sm text-error">{error}</p>}
        </form>
      </Card>
    </>}
  </div>
}
