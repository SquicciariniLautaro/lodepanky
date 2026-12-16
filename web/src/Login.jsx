// Login.jsx
// Ingreso al panel. No hay registro: solo entran los mails cargados en la
// tabla "administradores" (ver DESPLIEGUE.md). La primera vez, o si se olvidan
// la contraseña, piden un link por mail para elegirla.

import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { MODO_PRUEBA } from './api.js'
import { iniciarSesion, pedirLinkClave } from './apiAdmin.js'
import Logo from './componentes/Logo.jsx'

export default function Login({ alEntrar }) {
  // 'entrar' | 'pedir' (el link para elegir contraseña) | 'pedido' (ya se mando)
  const [paso, setPaso] = useState('entrar')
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
      if (paso === 'pedir') {
        await pedirLinkClave(correo)
        setPaso('pedido')
      } else {
        alEntrar(await iniciarSesion(correo, clave))
      }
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

          {paso === 'entrar' && (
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
          )}

          {paso === 'pedir' && (
            <p className="mt-3 text-sm text-carbon-300">
              Te mandamos un link a ese mail para que elijas tu contraseña.
            </p>
          )}

          {paso === 'pedido' && (
            <p role="status" className="mt-4 rounded-xl border border-carbon-700 bg-carbon-850 px-3 py-2.5 text-sm text-crema">
              {MODO_PRUEBA
                ? 'En la página real te llegaría un mail con el link para elegir tu contraseña.'
                : 'Si ese mail tiene acceso al panel, en un minuto te llega el link para elegir tu contraseña. Revisá también la carpeta de spam.'}
            </p>
          )}

          {error && (
            <p role="alert" className="mt-4 rounded-xl border border-rojo/40 bg-rojo/10 px-3 py-2 text-sm text-crema">
              {error}
            </p>
          )}

          {paso !== 'pedido' && (
            <button type="submit" disabled={enviando} className="boton boton-crema mt-6 w-full py-3">
              {paso === 'pedir' ? (enviando ? 'Mandando...' : 'Mandarme el link') : enviando ? 'Entrando...' : 'Entrar'}
            </button>
          )}

          <p className="mt-4 text-center">
            <button
              type="button"
              onClick={() => {
                setPaso(paso === 'entrar' ? 'pedir' : 'entrar')
                setError('')
              }}
              className="enlace-raya text-sm text-carbon-300 hover:text-crema"
            >
              {paso === 'entrar' ? '¿Primera vez u olvidaste tu contraseña?' : 'Volver a entrar con mi contraseña'}
            </button>
          </p>

          <p className="mt-2 text-center">
            <Link to="/" className="enlace-raya text-xs text-carbon-400 hover:text-crema">
              Volver a la página de turnos
            </Link>
          </p>
        </form>
      </div>
    </div>
  )
}
