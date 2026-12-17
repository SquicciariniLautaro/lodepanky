// ElegirClave.jsx
// Elegir la contraseña del panel. Se usa en dos casos (ver Admin.jsx):
//   * con el link del mail (/admin#clave=...): la primera vez o si se la olvido;
//   * al entrar con una contraseña temporal: tiene que elegir una nueva.
// "guardar" recibe la contraseña nueva y devuelve la sesion. Al guardarla queda adentro.

import { useRef, useState } from 'react'
import { MODO_PRUEBA } from './api.js'
import Logo from './componentes/Logo.jsx'
import { CLAVE_MINIMA, problemaDeClave } from './servicios/clave.js'

export default function ElegirClave({
  titulo = 'Elegí tu contraseña',
  subtitulo = 'Para entrar al panel de Panky',
  guardar,
  alEntrar,
  alCancelar,
  textoCancelar = 'Ir a entrar con mi contraseña',
}) {
  const [nueva, setNueva] = useState('')
  const [repetida, setRepetida] = useState('')
  const [error, setError] = useState('')

  const ocupado = useRef(false)
  const [enviando, setEnviando] = useState(false)

  async function enviar(evento) {
    evento.preventDefault()
    if (ocupado.current) return
    const problema = problemaDeClave(nueva, repetida)
    if (problema) return setError(problema)

    ocupado.current = true
    setEnviando(true)
    setError('')
    try {
      alEntrar(await guardar(nueva))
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
        <form onSubmit={enviar} className="animate-aparecer tarjeta w-full max-w-sm p-7">
          <div className="flex flex-col items-center text-center">
            <Logo className="h-20 w-20" />
            <h1 className="mt-4 text-2xl font-semibold">{titulo}</h1>
            <p className="text-xs text-carbon-400">{subtitulo}</p>
          </div>

          {MODO_PRUEBA && (
            <p className="mt-5 rounded-xl bg-carbon-850 px-3 py-2 text-xs text-carbon-300">
              Modo prueba: la contraseña no se guarda en ningún lado.
            </p>
          )}

          <label className="etiqueta mt-6">
            Contraseña nueva
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={CLAVE_MINIMA}
              maxLength={72}
              value={nueva}
              onChange={(evento) => setNueva(evento.target.value)}
              className="campo mt-1.5"
            />
          </label>
          <p className="mt-1.5 text-xs text-carbon-400">Al menos {CLAVE_MINIMA} letras o números.</p>

          <label className="etiqueta mt-3">
            Repetila
            <input
              type="password"
              autoComplete="new-password"
              required
              value={repetida}
              onChange={(evento) => setRepetida(evento.target.value)}
              className="campo mt-1.5"
            />
          </label>

          {error && (
            <p role="alert" className="mt-4 rounded-xl border border-rojo/40 bg-rojo/10 px-3 py-2 text-sm text-crema">
              {error}
            </p>
          )}

          <button type="submit" disabled={enviando} className="boton boton-crema mt-6 w-full py-3">
            {enviando ? 'Guardando...' : 'Guardar y entrar'}
          </button>

          <p className="mt-4 text-center">
            <button type="button" onClick={alCancelar} className="enlace-raya text-xs text-carbon-400 hover:text-crema">
              {textoCancelar}
            </button>
          </p>
        </form>
      </div>
    </div>
  )
}
