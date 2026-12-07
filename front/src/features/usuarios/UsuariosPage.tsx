import { useRef, useState, type FormEvent } from 'react'
import { KeyRound, Pencil, Plus, ShieldCheck, UserRoundCheck, UserRoundX } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { ErrorCarga, SkeletonLista } from '@/features/expediente/componentes/Estados'
import { ApiError } from '@/lib/api'
import { backend } from '@/lib/backend'
import type { Rol, Usuario } from '@/lib/esquemas'
import { useAsync } from '@/lib/useAsync'

const ROLES: { valor: Rol; etiqueta: string }[] = [
  { valor: 'medico', etiqueta: 'Médico' },
  { valor: 'admin', etiqueta: 'Administrador' },
]
const CORREO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/** Contraseña temporal fácil de dictar: sin 0/O ni 1/l. */
function temporal(): string {
  const letras = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'
  const r = crypto.getRandomValues(new Uint32Array(10))
  return Array.from(r, (n) => letras[n % letras.length]).join('')
}

const mensaje = (err: unknown, porDefecto: string) =>
  err instanceof ApiError && err.status === 409
    ? (err.message || 'Ya existe una cuenta con ese correo.')
    : err instanceof ApiError && err.status === 403
      ? 'Solo el administrador puede hacer esto.'
      : porDefecto

interface FormCuenta {
  nombre: string
  correo: string
  cedula: string
  especialidad: string
  rol: Rol
}
const vacia = (): FormCuenta => ({ nombre: '', correo: '', cedula: '', especialidad: 'Dermatología', rol: 'medico' })
const problemaDe = (f: FormCuenta) =>
  !f.nombre.trim() || !f.especialidad.trim()
    ? 'Nombre y especialidad son obligatorios.'
    : !CORREO.test(f.correo.trim())
      ? 'Escribe un correo válido.'
      : null

/**
 * Módulo del administrador: crear cuentas (médico o administrador), editarlas, activarlas o desactivarlas
 * y ponerles una contraseña temporal. Para los demás usuarios la ruta muestra que no tienen acceso.
 */
export function UsuariosPage() {
  const yo = useAsync(backend.auth.yo, [])
  const esAdmin = yo.status === 'ok' && yo.data.rol === 'admin'
  // Solo se pide la lista cuando ya se sabe que es administrador (para otros, el backend responde 403).
  const lista = useAsync(() => (esAdmin ? backend.admin.usuarios() : new Promise<Usuario[]>(() => {})), [esAdmin])
  const [nueva, setNueva] = useState(false)
  const [editando, setEditando] = useState<Usuario | null>(null)
  const [clave, setClave] = useState<{ usuario: Usuario; valor: string } | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  if (yo.status === 'ok' && yo.data.rol !== 'admin')
    return (
      <Callout tipo="aviso" titulo="Solo el administrador puede ver esta sección">
        Si necesitas una cuenta nueva o cambiar la de alguien, pídeselo al administrador.
      </Callout>
    )

  const usuarios = lista.status === 'ok' ? lista.data : lista.status === 'loading' ? lista.anterior : undefined
  const miId = yo.status === 'ok' ? yo.data.id : null

  async function alternarActivo(u: Usuario) {
    setAviso(null)
    try {
      await backend.admin.editar(u.id, { activo: !u.activo })
      lista.recargar()
    } catch (err) {
      setAviso(mensaje(err, 'No se pudo cambiar el estado de la cuenta.'))
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-[1100px] flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Usuarios del sistema</h1>
          <p className="text-sm text-gris-500">Cuentas de médicos y administradores. Una cuenta desactivada ya no puede iniciar sesión.</p>
        </div>
        {!nueva && (
          <Button onClick={() => setNueva(true)}>
            <Plus aria-hidden /> Nueva cuenta
          </Button>
        )}
      </header>

      {nueva && (
        <NuevaCuenta
          onCancelar={() => setNueva(false)}
          onCreada={(u, valor) => {
            setNueva(false)
            setClave({ usuario: u, valor })
            lista.recargar()
          }}
        />
      )}

      {clave && (
        <Callout tipo="exito" titulo={`Contraseña temporal de ${clave.usuario.nombre}`}>
          <p>
            Dásela a la persona: <span className="select-all rounded bg-blanco px-1.5 py-0.5 font-mono text-base font-semibold">{clave.valor}</span>
          </p>
          <p className="mt-1">No se vuelve a mostrar. Al entrar, puede cambiarla en «Mi cuenta».</p>
          <Button variant="ghost" size="sm" className="mt-1 px-0" onClick={() => setClave(null)}>
            Listo, ya la anoté
          </Button>
        </Callout>
      )}
      {aviso && <Callout tipo="aviso" titulo={aviso} />}

      {lista.status === 'error' ? (
        <ErrorCarga error={lista.error} onReintentar={lista.recargar} />
      ) : !usuarios ? (
        <SkeletonLista filas={4} />
      ) : (
        <Card className="overflow-hidden p-0">
          <ul className="divide-y divide-gris-100">
            {usuarios.map((u) => (
              <li key={u.id} className={`flex flex-wrap items-center gap-3 px-5 py-4 ${u.activo ? '' : 'bg-gris-50'}`}>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    <span className={u.activo ? '' : 'text-gris-500'}>{u.nombre}</span>
                    {u.id === miId && <span className="text-xs font-normal text-gris-500">(tú)</span>}
                    {u.rol === 'admin' && (
                      <Badge variant="info">
                        <ShieldCheck className="size-3.5" aria-hidden /> Administrador
                      </Badge>
                    )}
                    {!u.activo && <Badge variant="neutral">Desactivada</Badge>}
                  </p>
                  <p className="mt-0.5 text-sm text-gris-700">
                    {u.correo} · {u.especialidad}
                    {u.cedula_profesional && <span className="font-mono"> · Céd. {u.cedula_profesional}</span>}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => setEditando(u)}>
                    <Pencil aria-hidden /> Editar
                  </Button>
                  {u.id !== miId && (
                    <>
                      <ContrasenaTemporal usuario={u} onLista={(valor) => setClave({ usuario: u, valor })} onError={setAviso} />
                      <Button variant="outline" size="sm" onClick={() => alternarActivo(u)}>
                        {u.activo ? <UserRoundX aria-hidden /> : <UserRoundCheck aria-hidden />}
                        {u.activo ? 'Desactivar' : 'Activar'}
                      </Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {editando && (
        <EditarCuenta
          usuario={editando}
          esYo={editando.id === miId}
          onCerrar={() => setEditando(null)}
          onGuardada={() => {
            setEditando(null)
            lista.recargar()
          }}
        />
      )}
    </section>
  )
}

function CamposCuenta({ f, poner, rolBloqueado = false }: { f: FormCuenta; poner: (c: Partial<FormCuenta>) => void; rolBloqueado?: boolean }) {
  return (
    <>
      <Field label="Nombre completo" requerido>
        <Input value={f.nombre} maxLength={150} onChange={(e) => poner({ nombre: e.target.value })} placeholder="Ej. Dra. Ana Ruiz" />
      </Field>
      <Field label="Correo electrónico" requerido ayuda="Con él inicia sesión.">
        <Input type="email" value={f.correo} maxLength={150} onChange={(e) => poner({ correo: e.target.value })} />
      </Field>
      <Field label="Cédula profesional" ayuda="Sin cédula, la cuenta no entra al expediente clínico (pacientes, citas, notas).">
        <Input value={f.cedula} maxLength={20} className="font-mono" onChange={(e) => poner({ cedula: e.target.value })} />
      </Field>
      <Field label="Especialidad" requerido>
        <Input value={f.especialidad} maxLength={100} onChange={(e) => poner({ especialidad: e.target.value })} />
      </Field>
      <Field label="Rol" ayuda={rolBloqueado ? 'No puedes quitarte el rol de administrador.' : 'Si tiene cédula, el administrador también trabaja como médico.'}>
        <Select value={f.rol} disabled={rolBloqueado} onChange={(e) => poner({ rol: e.target.value as Rol })}>
          {ROLES.map((r) => (
            <option key={r.valor} value={r.valor}>
              {r.etiqueta}
            </option>
          ))}
        </Select>
      </Field>
    </>
  )
}

function NuevaCuenta({ onCancelar, onCreada }: { onCancelar: () => void; onCreada: (u: Usuario, clave: string) => void }) {
  const [f, setF] = useState(vacia)
  const [clave, setClave] = useState(temporal)
  const [estado, setEstado] = useState<{ guardando: boolean; error: string | null }>({ guardando: false, error: null })
  const poner = (c: Partial<FormCuenta>) => (setF((x) => ({ ...x, ...c })), setEstado((e) => ({ ...e, error: null })))

  async function crear(e: FormEvent) {
    e.preventDefault()
    const problema = problemaDe(f) ?? (clave.length < 8 ? 'La contraseña temporal debe tener al menos 8 caracteres.' : null)
    if (problema) return setEstado({ guardando: false, error: problema })
    setEstado({ guardando: true, error: null })
    try {
      const u = await backend.admin.crear({
        nombre: f.nombre.trim(),
        correo: f.correo.trim(),
        cedula_profesional: f.cedula.trim() || null,
        especialidad: f.especialidad.trim(),
        rol: f.rol,
        contraseña: clave,
      })
      onCreada(u, clave)
    } catch (err) {
      setEstado({ guardando: false, error: mensaje(err, 'No se pudo crear la cuenta.') })
    }
  }

  return (
    <Card>
      <form onSubmit={crear} noValidate className="space-y-4">
        <CardTitle>Nueva cuenta</CardTitle>
        <fieldset disabled={estado.guardando} className="grid gap-4 md:grid-cols-2">
          <CamposCuenta f={f} poner={poner} />
          <Field label="Contraseña temporal" requerido ayuda="Se la das a la persona; ella la cambia en «Mi cuenta».">
            <div className="flex gap-2">
              <Input value={clave} maxLength={72} className="font-mono" onChange={(e) => setClave(e.target.value)} />
              <Button type="button" variant="outline" onClick={() => setClave(temporal())}>
                Otra
              </Button>
            </div>
          </Field>
        </fieldset>
        {estado.error && (
          <p role="alert" className="text-sm text-error">
            {estado.error}
          </p>
        )}
        <div className="flex gap-2">
          <Button type="submit" disabled={estado.guardando}>
            {estado.guardando ? 'Creando…' : 'Crear cuenta'}
          </Button>
          <Button type="button" variant="ghost" onClick={onCancelar} disabled={estado.guardando}>
            Cancelar
          </Button>
        </div>
      </form>
    </Card>
  )
}

function EditarCuenta({ usuario, esYo, onCerrar, onGuardada }: { usuario: Usuario; esYo: boolean; onCerrar: () => void; onGuardada: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const [f, setF] = useState<FormCuenta>({
    nombre: usuario.nombre,
    correo: usuario.correo,
    cedula: usuario.cedula_profesional ?? '',
    especialidad: usuario.especialidad,
    rol: usuario.rol,
  })
  const [estado, setEstado] = useState<{ guardando: boolean; error: string | null }>({ guardando: false, error: null })
  const poner = (c: Partial<FormCuenta>) => (setF((x) => ({ ...x, ...c })), setEstado((e) => ({ ...e, error: null })))

  async function guardar(e: FormEvent) {
    e.preventDefault()
    const problema = problemaDe(f)
    if (problema) return setEstado({ guardando: false, error: problema })
    setEstado({ guardando: true, error: null })
    try {
      await backend.admin.editar(usuario.id, {
        nombre: f.nombre.trim(),
        correo: f.correo.trim(),
        cedula_profesional: f.cedula.trim() || null,
        especialidad: f.especialidad.trim(),
        ...(esYo ? {} : { rol: f.rol }),
      })
      onGuardada()
    } catch (err) {
      setEstado({ guardando: false, error: mensaje(err, 'No se pudieron guardar los cambios.') })
    }
  }

  return (
    <dialog
      ref={(d) => {
        dialogo.current = d
        if (d && !d.open) d.showModal()
      }}
      aria-labelledby="editar-titulo"
      onClose={onCerrar}
      className="m-auto w-[640px] max-w-[calc(100%-32px)] rounded-lg bg-blanco text-gris-900 backdrop:bg-gris-900/25"
    >
      <form onSubmit={guardar} noValidate className="space-y-4 p-6">
        <h2 id="editar-titulo" className="font-display text-lg font-semibold">
          Editar cuenta
        </h2>
        <fieldset disabled={estado.guardando} className="grid gap-4 md:grid-cols-2">
          <CamposCuenta f={f} poner={poner} rolBloqueado={esYo} />
        </fieldset>
        {estado.error && (
          <p role="alert" className="text-sm text-error">
            {estado.error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => dialogo.current?.close()} disabled={estado.guardando}>
            Cancelar
          </Button>
          <Button type="submit" disabled={estado.guardando}>
            {estado.guardando ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      </form>
    </dialog>
  )
}

/** Pone una contraseña temporal nueva (para quien olvidó la suya). Pide confirmación. */
function ContrasenaTemporal({ usuario, onLista, onError }: { usuario: Usuario; onLista: (clave: string) => void; onError: (m: string) => void }) {
  const [ocupado, setOcupado] = useState(false)
  async function poner() {
    if (!window.confirm(`¿Poner una contraseña temporal nueva a ${usuario.nombre}? La anterior deja de servir.`)) return
    const clave = temporal()
    setOcupado(true)
    try {
      await backend.admin.editar(usuario.id, { contraseña: clave })
      onLista(clave)
    } catch (err) {
      onError(mensaje(err, 'No se pudo cambiar la contraseña.'))
    } finally {
      setOcupado(false)
    }
  }
  return (
    <Button variant="outline" size="sm" onClick={poner} disabled={ocupado}>
      <KeyRound aria-hidden /> Contraseña temporal
    </Button>
  )
}
