import { EnConstruccion } from '@/components/EnConstruccion'
import { useState } from 'react'
import { Link } from 'react-router'
import './LoginPage.css'
import loginIlustracion from './login-skinnmed.png'

export function LoginPage() {
  const [mostrarContrasena, setMostrarContrasena] = useState(false)

  return (
    <main className="login-page">
      <section className="login-card">
        <aside className="login-brand">
          <span className="login-brand__logo">SKINNMED</span>
          <span className="login-brand__subtitle">GESTIÓN CLÍNICA ESTÉTICA</span>

          <div className="login-brand__illustration" aria-hidden="true">
            <img src={loginIlustracion} alt="" />
          </div>

          <p className="login-brand__message">
            Tu clínica,
            <br />
            organizada en un solo lugar.
          </p>
        </aside>

        <section className="login-panel" aria-labelledby="login-title">
          <h1 id="login-title">Bienvenido de nuevo</h1>
          <p className="login-panel__description">
            Ingresa a tu cuenta para continuar
          </p>

          <form
            className="login-form"
            onSubmit={(event) => event.preventDefault()}
          >
            <label htmlFor="login-email">Correo electrónico</label>
            <input
              id="login-email"
              name="email"
              type="email"
              placeholder="nombre@clinica.com"
              autoComplete="username"
              required
            />

            <label htmlFor="login-password">Contraseña</label>
            <div className="login-password">
              <input
                id="login-password"
                name="password"
                type={mostrarContrasena ? 'text' : 'password'}
                placeholder="Ingresa tu contraseña"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                onClick={() => setMostrarContrasena(!mostrarContrasena)}
                aria-label={
                  mostrarContrasena
                    ? 'Ocultar contraseña'
                    : 'Mostrar contraseña'
                }
              >
                {mostrarContrasena ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>

            <button className="login-submit" type="submit">
              Iniciar sesión
            </button>
          </form>

          <div className="login-divider" />

          <p className="login-register">
            ¿Aún no tienes cuenta? <Link to="/registro">Crear cuenta</Link>
          </p>

          <small className="login-footer">
            © 2026 SKINNMED · Acceso seguro
          </small>
        </section>
      </section>
    </main>
  )
}

export function RegistroPage() {
  return <EnConstruccion titulo="Registro" responsable="Jesús Cervantes" />
}
