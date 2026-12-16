// componentes/Pie.jsx
// Pie de pagina: la firma de Lambda Soluciones Digitales (negro, λ amarilla con
// brillo y grilla de puntos, la misma de Las Palmeras Club) y, en la pagina de
// turnos, un candado discreto que lleva al panel.

import { Link } from 'react-router'
import { FIRMA } from '../negocio.js'

export default function Pie({ conCandado = false }) {
  return (
    <footer className="relative mt-auto">
      <a
        href={FIRMA.instagram}
        target="_blank"
        rel="noopener noreferrer"
        className="group relative block overflow-hidden border-t border-white/5 bg-black"
        aria-label={`Sitio realizado por ${FIRMA.nombre}. Ver su Instagram`}
      >
        {/* Grilla sutil de puntos, como en su Instagram. */}
        <div
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            backgroundImage: 'radial-gradient(rgb(255 214 10 / 0.35) 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
          aria-hidden="true"
        />
        <div className="relative mx-auto flex max-w-5xl flex-col items-center gap-3 px-4 pt-6 pb-10 text-center sm:flex-row sm:items-start sm:justify-between sm:pb-12 sm:text-left">
          <div className="flex items-center gap-3">
            <span
              className="grid size-11 shrink-0 place-items-center rounded-full bg-[radial-gradient(circle,#2a2405_0%,#000_70%)] text-2xl font-bold text-lambda ring-1 ring-lambda/25 transition group-hover:scale-110"
              style={{ textShadow: '0 0 8px rgb(255 214 10 / 0.9), 0 0 22px rgb(255 214 10 / 0.6)' }}
              aria-hidden="true"
            >
              λ
            </span>
            <span className="leading-tight">
              <span className="block text-[11px] tracking-[0.25em] text-white/50 uppercase">Diseño y desarrollo</span>
              <span className="block text-sm font-semibold text-white">
                Lambda <span className="text-lambda">Soluciones Digitales</span>
              </span>
            </span>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-lambda/40 px-4 py-1.5 text-xs font-medium text-lambda transition group-hover:border-lambda group-hover:bg-lambda group-hover:text-black">
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="5" />
              <circle cx="12" cy="12" r="4" />
              <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
            </svg>
            @lambdasoluciones
          </span>
        </div>
      </a>

      {conCandado && (
        // Fuera de la firma (un link no puede ir dentro de otro), abajo a la derecha.
        <Link
          to="/admin"
          aria-label="Ingreso del administrador"
          title="Ingreso del administrador"
          className="absolute right-3 bottom-2 rounded p-1 text-white/20 transition-colors duration-200 hover:text-white/60 focus-visible:text-white/60"
        >
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="5" y="11" width="14" height="9" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
        </Link>
      )}
    </footer>
  )
}
