// Login.jsx
// Ingreso al panel. No hay registro: los usuarios se crean a mano en Supabase
// (ver DESPLIEGUE.md).

import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { MODO_PRUEBA } from './api.js'
import { iniciarSesion } from './apiAdmin.js'
import Logo from './componentes/Logo.jsx'

export default function Login({ alEntrar }) {
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')

  // Bloqueo contra el doble toque: el ref corta el segundo toque al instante;
  // el estado deshabilita el boton a la vista.
  const ocupado = useRef(false)
  const [enviando, setEnviando] = useState(false)

  async function entrar(evento) {
    evento.preventDefault()
    if (ocupado.current) return
    ocupado.current = true
    setEnviando(true)
    setError('')
    try {
      alEntrar(await iniciarSesion(correo, clave))
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      ocupado.current = false
      setEnviando(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <div className="poste h-1.5" aria-hidden="true" />
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <form onSubmit={entrar} className="animate-aparecer tarjeta w-full max-w-sm p-7">
          <div className="flex flex-col items-center text-center">
            <Logo className="h-20 w-20" />
            <h1 className="mt-4 text-2xl font-semibold">Panel de Panky</h1>
            <p className="text-xs text-carbon-400">Agenda, turnos y finanzas</p>
          </div>

          {MODO_PRUEBA && (
            <p className="mt-5 rounded-xl bg-carbon-850 px-3 py-2 text-xs text-carbon-300">
              Modo prueba: entrá con cualquier correo y contraseña.
            </p>
          )}

          <label className="etiqueta mt-6">
            Correo
            <input
              type="email"
              autoComplete="username"
              required
              value={correo}
              onChange={(evento) => setCorreo(evento.target.value)}
              className="campo mt-1.5"
            />
          </label>

          <label className="etiqueta mt-3">
            Contraseña
            <input
              type="password"
              autoComplete="current-password"
              required
              value={clave}
              onChange={(evento) => setClave(evento.target.value)}
              className="campo mt-1.5"
            />
          </label>

          {error && (
            <p role="alert" className="mt-4 rounded-xl border border-rojo/40 bg-rojo/10 px-3 py-2 text-sm text-crema">
              {error}
            </p>
          )}

          <button type="submit" disabled={enviando} className="boton boton-crema mt-6 w-full py-3">
            {enviando ? 'Entrando...' : 'Entrar'}
          </button>

          <p className="mt-4 text-center">
            <Link to="/" className="enlace-raya text-xs text-carbon-400 hover:text-crema">
              Volver a la página de turnos
            </Link>
          </p>
        </form>
      </div>
    </div>
  )
}
