// Admin.jsx
// El panel de Panky: agenda de turnos, finanzas y ajustes. Pide iniciar sesion.

import { useCallback, useEffect, useState } from 'react'
import { Toaster } from 'react-hot-toast'
import { Link } from 'react-router'
import { alVencerSesion, cambiarClaveTemporal, cerrarSesion, elegirClave, leerAjustes, verSesion } from './apiAdmin.js'
import { MODO_PRUEBA } from './api.js'
import Logo from './componentes/Logo.jsx'
import ElegirClave from './ElegirClave.jsx'
import Login from './Login.jsx'
import Agenda from './panel/Agenda.jsx'
import Ajustes from './panel/Ajustes.jsx'
import Finanzas from './panel/Finanzas.jsx'
import { tokenDelEnlace } from './servicios/clave.js'

const ESTILO_AVISOS = {
  style: { background: '#202024', color: '#f4f0e8', border: '1px solid #3b3b42', fontSize: '14px' },
}

const SECCIONES = [
  { clave: 'agenda', nombre: 'Agenda' },
  { clave: 'finanzas', nombre: 'Finanzas' },
  { clave: 'ajustes', nombre: 'Ajustes' },
]

export default function Admin() {
  const [sesion, setSesion] = useState(null)
  // El codigo del link del mail para elegir contraseña (/admin#clave=...).
  const [token, setToken] = useState(() => tokenDelEnlace(window.location.hash))

  // Saca el codigo de la direccion, para que no quede en el historial.
  function olvidarToken() {
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
    setToken('')
  }

  useEffect(() => {
    verSesion()
      .then(setSesion)
      .catch(() => setSesion({ activa: false }))
    return alVencerSesion(() => setSesion({ activa: false }))
  }, [])

  if (!sesion && !token) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Logo className="h-20 w-20 animate-pulse" />
      </div>
    )
  }

  return (
    <>
      <Toaster position="top-center" toastOptions={ESTILO_AVISOS} />
      {token ? (
        <ElegirClave
          guardar={(clave) => elegirClave(token, clave)}
          alEntrar={(nueva) => {
            olvidarToken()
            setSesion(nueva)
          }}
          alCancelar={olvidarToken}
        />
      ) : sesion.activa && sesion.cambiarClave ? (
        <ElegirClave
          titulo="Elegí una contraseña nueva"
          subtitulo="Entraste con una contraseña temporal"
          guardar={cambiarClaveTemporal}
          alEntrar={setSesion}
          alCancelar={async () => {
            await cerrarSesion()
            setSesion({ activa: false })
          }}
          textoCancelar="Salir"
        />
      ) : sesion.activa ? (
        <Panel correo={sesion.correo} alSalir={() => setSesion({ activa: false })} />
      ) : (
        <Login alEntrar={setSesion} />
      )}
    </>
  )
}

function Panel({ correo, alSalir }) {
  const [seccion, setSeccion] = useState(() => sessionStorage.getItem('panel-seccion') || 'agenda')
  const [ajustes, setAjustes] = useState(null)
  const [error, setError] = useState('')

  const cargarAjustes = useCallback(async () => {
    setError('')
    try {
      setAjustes(await leerAjustes())
    } catch (fallo) {
      setError(fallo.message)
    }
  }, [])

  useEffect(() => {
    cargarAjustes()
  }, [cargarAjustes])

  function cambiar(clave) {
    setSeccion(clave)
    sessionStorage.setItem('panel-seccion', clave)
    window.scrollTo({ top: 0 })
  }

  async function salir() {
    await cerrarSesion()
    alSalir()
  }

  return (
    <div className="min-h-screen pb-24 md:pb-10">
      <div className="poste h-1" aria-hidden="true" />
      <header className="sticky top-0 z-30 border-b border-carbon-800 bg-carbon-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Logo className="h-9 w-9" />
          <div className="min-w-0">
            <p className="truncate text-lg leading-tight font-semibold">Lo de Panky</p>
            <p className="truncate text-[11px] text-carbon-400">
              {MODO_PRUEBA ? 'Boceto · datos de prueba' : correo}
            </p>
          </div>

          {/* En la PC las secciones van arriba; en el celular, abajo (ver mas abajo). */}
          <nav className="ml-6 hidden gap-1 md:flex" aria-label="Secciones">
            {SECCIONES.map((item) => (
              <button
                key={item.clave}
                type="button"
                onClick={() => cambiar(item.clave)}
                aria-current={seccion === item.clave ? 'page' : undefined}
                className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors duration-200 ${
                  seccion === item.clave ? 'bg-crema text-carbon-950' : 'text-carbon-300 hover:bg-carbon-800 hover:text-crema'
                }`}
              >
                {item.nombre}
              </button>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1.5">
            <Link to="/" target="_blank" className="boton boton-borde boton-chico hidden sm:inline-flex">
              Ver página
            </Link>
            <button type="button" className="boton boton-suave boton-chico" onClick={salir}>
              Salir
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-5">
        {error ? (
          <div className="tarjeta flex flex-col items-center gap-3 p-8 text-center text-sm text-carbon-300">
            {error}
            <button type="button" className="boton boton-crema" onClick={cargarAjustes}>
              Reintentar
            </button>
          </div>
        ) : !ajustes ? (
          <p className="py-16 text-center text-sm text-carbon-400">Cargando...</p>
        ) : seccion === 'agenda' ? (
          <Agenda ajustes={ajustes} />
        ) : seccion === 'finanzas' ? (
          <Finanzas hoy={ajustes.hoy} />
        ) : (
          <Ajustes ajustes={ajustes} alCambiar={cargarAjustes} />
        )}
      </main>

      {/* Barra de secciones abajo, al alcance del pulgar, en el celular. */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-carbon-800 bg-carbon-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        aria-label="Secciones"
      >
        {SECCIONES.map((item) => (
          <button
            key={item.clave}
            type="button"
            onClick={() => cambiar(item.clave)}
            aria-current={seccion === item.clave ? 'page' : undefined}
            className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold transition-colors ${
              seccion === item.clave ? 'text-crema' : 'text-carbon-500'
            }`}
          >
            <Icono clave={item.clave} />
            {item.nombre}
          </button>
        ))}
      </nav>
    </div>
  )
}

function Icono({ clave }) {
  const comun = { viewBox: '0 0 24 24', className: 'h-5 w-5', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, 'aria-hidden': true }
  if (clave === 'agenda') {
    return (
      <svg {...comun}>
        <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
        <path d="M3.5 10h17M8 3v4M16 3v4" strokeLinecap="round" />
      </svg>
    )
  }
  if (clave === 'finanzas') {
    return (
      <svg {...comun}>
        <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <svg {...comun}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.5v3M12 18.5v3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M2.5 12h3M18.5 12h3M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1" strokeLinecap="round" />
    </svg>
  )
}
