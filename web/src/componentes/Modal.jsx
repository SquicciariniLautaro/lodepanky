// componentes/Modal.jsx
// Ventana modal. Se usa para todos los formularios y confirmaciones. En el
// celular sube desde abajo; en la PC queda centrada.

import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useAccion } from '../panel/useAccion.js'

export default function Modal({ titulo, alCerrar, children, ancho = 'sm:max-w-md' }) {
  // Escape cierra la ventana, y mientras esta abierta el fondo no se desliza.
  useEffect(() => {
    const alTeclear = (evento) => evento.key === 'Escape' && alCerrar()
    document.addEventListener('keydown', alTeclear)
    const anterior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', alTeclear)
      document.body.style.overflow = anterior
    }
  }, [alCerrar])

  // Se dibuja colgada de <body> (un "portal"): si estuviera adentro de algo
  // que se anima, el "fixed" se centraria en ese algo y no en la pantalla.
  return createPortal(
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 backdrop-blur-[2px] sm:items-center sm:p-3"
      onMouseDown={(evento) => evento.target === evento.currentTarget && alCerrar()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className={`animate-aparecer flex max-h-[94vh] w-full ${ancho} flex-col rounded-t-3xl border border-carbon-700 bg-carbon-900 shadow-2xl sm:rounded-3xl`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-carbon-700/80 px-5 py-4">
          <h2 className="min-w-0 text-xl font-semibold break-words">{titulo}</h2>
          <button
            type="button"
            onClick={alCerrar}
            aria-label="Cerrar"
            className="shrink-0 rounded-lg p-1.5 text-carbon-400 transition-colors duration-200 hover:bg-carbon-800 hover:text-crema"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto px-5 py-5">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

// Pregunta de si o no antes de una accion que no se deshace facil.
// "alConfirmar" es async; el boton queda bloqueado mientras corre y la
// ventana se cierra sola si termino bien.
export function Confirmar({ titulo, children, textoBoton = 'Confirmar', peligro = false, exito, alConfirmar, alCerrar }) {
  const [ocupado, ejecutar] = useAccion()

  return (
    <Modal titulo={titulo} alCerrar={alCerrar} ancho="sm:max-w-sm">
      <div className="text-sm break-words text-carbon-300">{children}</div>
      <div className="mt-6 grid grid-cols-2 gap-2">
        <button type="button" className="boton boton-borde" onClick={alCerrar} disabled={ocupado}>
          Volver
        </button>
        <button
          type="button"
          className={`boton ${peligro ? 'boton-rojo' : 'boton-crema'}`}
          disabled={ocupado}
          onClick={() => ejecutar(alConfirmar, { exito, alTerminar: alCerrar })}
        >
          {ocupado ? 'Un momento...' : textoBoton}
        </button>
      </div>
    </Modal>
  )
}
