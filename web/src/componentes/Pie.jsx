// componentes/Pie.jsx
// Pie de pagina, en dos partes:
//   * el de Lo de Panky: logo, direccion, WhatsApp, Instagram y el candado
//     discreto que lleva al panel;
//   * debajo, la firma de Lambda Soluciones Digitales (negro, λ amarilla con
//     brillo y grilla de puntos, la misma de Las Palmeras Club).

import { Link } from 'react-router'
import { FIRMA, NEGOCIO } from '../negocio.js'
import { enlaceMapa } from '../servicios/agenda.js'
import { enlaceWhatsApp, numeroLegible } from '../servicios/whatsapp.js'
import Logo from './Logo.jsx'

// "negocio": { direccion, whatsapp } que vienen de la base (Ajustes del panel).
// Mientras carga la pagina puede no estar: se muestra lo fijo.
export default function Pie({ negocio = null }) {
  return (
    <footer className="mt-auto">
      <PieDelLocal negocio={negocio} />
      <FirmaLambda />
    </footer>
  )
}

function PieDelLocal({ negocio }) {
  const usuarioInstagram = NEGOCIO.instagram.replace(/\/+$/, '').split('/').pop()
  return (
    <section className="relative border-t border-carbon-800 bg-carbon-900">
      <div className="poste h-1" aria-hidden="true" />
      <div className="mx-auto grid max-w-5xl grid-cols-1 gap-8 px-4 py-10 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="flex items-center gap-4">
          <Logo className="h-16 w-16 shrink-0" />
          <div className="min-w-0">
            <p className="text-lg font-semibold text-crema">{NEGOCIO.nombre}</p>
            <p className="text-xs tracking-[0.2em] text-carbon-400 uppercase">
              {NEGOCIO.bajada} · {NEGOCIO.ciudad}
            </p>
          </div>
        </div>

        <ul className="grid grid-cols-1 gap-2.5 text-sm">
          {negocio?.direccion && (
            <li>
              <a href={enlaceMapa(negocio.direccion)} target="_blank" rel="noopener noreferrer" className="dato-pie">
                <Icono>
                  <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" />
                  <circle cx="12" cy="9.5" r="2.5" />
                </Icono>
                {negocio.direccion}
              </a>
            </li>
          )}
          {negocio?.whatsapp && (
            <li>
              <a href={enlaceWhatsApp(negocio.whatsapp)} target="_blank" rel="noopener noreferrer" className="dato-pie">
                <Icono>
                  <path d="M4 20l1.3-3.9A8 8 0 1 1 8 19.2Z" />
                  <path d="M9.5 9.5c.3 1.6 1.4 3 3 3.8l1-1 2 .8v1.4c-3.6.4-7-3-6.6-6.6h1.4l.8 2Z" />
                </Icono>
                WhatsApp {numeroLegible(negocio.whatsapp)}
              </a>
            </li>
          )}
          <li>
            <a href={NEGOCIO.instagram} target="_blank" rel="noopener noreferrer" className="dato-pie">
              <Icono>
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <circle cx="12" cy="12" r="4" />
                <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
              </Icono>
              @{usuarioInstagram}
            </a>
          </li>
        </ul>
      </div>

      <div className="mx-auto flex max-w-5xl items-center justify-between border-t border-carbon-800 px-4 py-3 text-xs text-carbon-500">
        <span>
          © {new Date().getFullYear()} {NEGOCIO.nombre}
        </span>
        <Link
          to="/admin"
          aria-label="Ingreso del administrador"
          title="Ingreso del administrador"
          className="rounded p-1 text-carbon-500 transition-colors duration-200 hover:text-crema focus-visible:text-crema"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="5" y="11" width="14" height="9" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
        </Link>
      </div>
    </section>
  )
}

function Icono({ children }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0 text-rojo"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

function FirmaLambda() {
  return (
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
  )
}
