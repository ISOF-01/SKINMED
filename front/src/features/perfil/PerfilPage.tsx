import { useEffect, useState, type FormEvent } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardTitle } from '@/components/ui/card'
import { Callout } from '@/components/ui/callout'
import { Field } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { ApiError } from '@/lib/api'
import { useAsync } from '@/lib/useAsync'
import { backend } from '@/lib/backend'
import type { Usuario, UsuarioUpdate } from '@/lib/esquemas'
import { Esqueleto } from '@/components/ui/skeleton'
import { SkeletonFormulario } from '@/features/expediente/componentes/Estados'

const campos = [
  ['actual', 'Contraseña actual'],
  ['nueva', 'Nueva contraseña'],
  ['confirmacion', 'Confirmar nueva contraseña'],
] as const

const CORREO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/** Mi cuenta: datos del médico (nombre, correo, cédula, especialidad) y cambio de contraseña. */
export function PerfilPage() {
  const perfil = useAsync<Usuario>(backend.auth.yo, [])
  return (
    <div className="mx-auto w-full max-w-[1000px] space-y-6">
      <h1 className="font-display text-2xl font-bold">Mi cuenta</h1>
      {perfil.status === 'loading' && (
        <Esqueleto texto="Cargando tu cuenta…" className="space-y-6">
          <SkeletonFormulario campos={4} />
          <SkeletonFormulario campos={3} columnas={3} />
        </Esqueleto>
      )}
      {perfil.status === 'error' && (
        <Callout tipo="aviso" titulo="No se pudo cargar tu cuenta" accion={<Button onClick={perfil.recargar}>Reintentar</Button>} />
      )}
      {perfil.status === 'ok' && (
        <>
          <DatosCuenta usuario={perfil.data} />
          <CambiarContrasena usuario={perfil.data} />
        </>
      )}
    </div>
  )
}

function DatosCuenta({ usuario: inicial }: { usuario: Usuario }) {
  const [usuario, setUsuario] = useState(inicial)
  const [form, setForm] = useState(() => aForm(inicial))
  const [actual, setActual] = useState('')
  const [estado, setEstado] = useState<{ tipo: 'idle' | 'guardando' | 'ok' } | { tipo: 'error'; msg: string }>({ tipo: 'idle' })
  useEffect(() => setForm(aForm(usuario)), [usuario])

  const correoCambio = form.correo.trim().toLowerCase() !== usuario.correo.toLowerCase()
  const cambios: UsuarioUpdate = {}
  if (form.nombre.trim() !== usuario.nombre) cambios.nombre = form.nombre.trim()
  if (correoCambio) cambios.correo = form.correo.trim()
  if ((form.cedula.trim() || null) !== (usuario.cedula_profesional ?? null)) cambios.cedula_profesional = form.cedula.trim() || null
  if (form.especialidad.trim() !== usuario.especialidad) cambios.especialidad = form.especialidad.trim()
  const hayCambios = Object.keys(cambios).length > 0

  const poner = (campo: keyof typeof form, valor: string) => {
    setForm((f) => ({ ...f, [campo]: valor }))
    if (estado.tipo !== 'guardando') setEstado({ tipo: 'idle' })
  }

  async function guardar(e: FormEvent) {
    e.preventDefault()
    if (!form.nombre.trim() || !form.especialidad.trim()) return setEstado({ tipo: 'error', msg: 'Nombre y especialidad no pueden quedar vacíos.' })
    if (!CORREO.test(form.correo.trim())) return setEstado({ tipo: 'error', msg: 'Escribe un correo válido.' })
    if (correoCambio && !actual) return setEstado({ tipo: 'error', msg: 'Para cambiar el correo escribe tu contraseña actual.' })
    setEstado({ tipo: 'guardando' })
    try {
      const nuevo = await backend.usuarios.editar(usuario.id, correoCambio ? { ...cambios, contraseña_actual: actual } : cambios)
      setUsuario(nuevo)
      setActual('')
      setEstado({ tipo: 'ok' })
    } catch (err) {
      const msg =
        err instanceof ApiError && err.status === 403
          ? 'La contraseña actual no es correcta.'
          : err instanceof ApiError && err.status === 409
            ? 'Ya existe otra cuenta con ese correo.'
            : 'No se pudieron guardar los cambios. Inténtalo de nuevo.'
      setEstado({ tipo: 'error', msg })
    }
  }

  return (
    <Card>
      <form onSubmit={guardar} noValidate className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>Datos de la cuenta</CardTitle>
          {usuario.rol === 'admin' && <Badge variant="info">Administrador</Badge>}
        </div>
        <fieldset disabled={estado.tipo === 'guardando'} className="grid gap-4 md:grid-cols-2">
          <Field label="Nombre completo" requerido ayuda="Como aparece en notas, consentimientos y la historia clínica.">
            <Input value={form.nombre} maxLength={150} onChange={(e) => poner('nombre', e.target.value)} autoComplete="name" />
          </Field>
          <Field label="Correo electrónico" requerido ayuda="Con él inicias sesión.">
            <Input type="email" value={form.correo} maxLength={150} onChange={(e) => poner('correo', e.target.value)} autoComplete="email" />
          </Field>
          <Field label="Cédula profesional">
            <Input value={form.cedula} maxLength={20} onChange={(e) => poner('cedula', e.target.value)} className="font-mono" />
          </Field>
          <Field label="Especialidad" requerido>
            <Input value={form.especialidad} maxLength={100} onChange={(e) => poner('especialidad', e.target.value)} />
          </Field>
          {correoCambio && (
            <Field label="Contraseña actual" requerido ayuda="Por seguridad, cambiar el correo la pide.">
              <Input type="password" value={actual} onChange={(e) => setActual(e.target.value)} autoComplete="current-password" />
            </Field>
          )}
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!hayCambios || estado.tipo === 'guardando'}>
            {estado.tipo === 'guardando' ? 'Guardando…' : 'Guardar cambios'}
          </Button>
          {hayCambios && estado.tipo !== 'guardando' && (
            <Button type="button" variant="ghost" onClick={() => (setForm(aForm(usuario)), setActual(''), setEstado({ tipo: 'idle' }))}>
              Descartar
            </Button>
          )}
          {estado.tipo === 'ok' && <Callout tipo="exito" titulo="Cambios guardados" />}
        </div>
        {estado.tipo === 'error' && (
          <p role="alert" className="text-sm text-error">
            {estado.msg}
          </p>
        )}
      </form>
    </Card>
  )
}

const aForm = (u: Usuario) => ({ nombre: u.nombre, correo: u.correo, cedula: u.cedula_profesional ?? '', especialidad: u.especialidad })

function CambiarContrasena({ usuario }: { usuario: Usuario }) {
  const [guardando, setGuardando] = useState(false)
  const [exito, setExito] = useState(false)
  const [error, setError] = useState('')

  async function actualizar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (guardando || exito) return
    const formulario = event.currentTarget
    const datos = new FormData(formulario)
    const nueva = String(datos.get('nueva') ?? '')
    const actual = String(datos.get('actual') ?? '')
    setError('')
    if (nueva.length < 8) return setError('La nueva contraseña debe tener al menos 8 caracteres.')
    if (nueva !== datos.get('confirmacion')) return setError('Las contraseñas nuevas deben coincidir.')
    setGuardando(true)
    try {
      // El backend comprueba la contraseña actual en la misma petición (403 si no coincide).
      await backend.usuarios.editar(usuario.id, { contraseña: nueva, contraseña_actual: actual })
      formulario.reset()
      setExito(true)
    } catch (fallo) {
      setError(
        fallo instanceof ApiError && fallo.status === 403
          ? 'La contraseña actual no es correcta.'
          : 'No se pudo actualizar la contraseña. Inténtalo de nuevo.',
      )
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Card className="space-y-4">
      <CardTitle>Cambiar contraseña</CardTitle>
      <form onSubmit={actualizar} onChange={() => { setExito(false); setError('') }} noValidate className="space-y-4">
        <fieldset disabled={guardando} className="grid gap-4 lg:grid-cols-3">
          {campos.map(([name, label]) => (
            <Field key={name} label={label} requerido>
              <Input
                name={name}
                type="password"
                required
                maxLength={72}
                autoComplete={name === 'actual' ? 'current-password' : 'new-password'}
              />
            </Field>
          ))}
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={guardando || exito}>
            {guardando ? 'Actualizando…' : 'Actualizar contraseña'}
          </Button>
          {exito && <Callout tipo="exito" titulo="Contraseña actualizada" />}
        </div>
        {error && (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        )}
      </form>
    </Card>
  )
}
