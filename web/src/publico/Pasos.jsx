// publico/Pasos.jsx
// Los pasos para sacar un turno: servicio, dia y hora.

import { forwardRef, useEffect, useState } from 'react'
import { agruparHoras, calendarioDelMes, mesesReservables } from '../servicios/agenda.js'
import { duracionTexto, fechaLarga, mesDe, nombreMes } from '../servicios/fechas.js'
import { pesos } from '../servicios/formato.js'

// Encabezado numerado de cada paso. Los pasos que todavia no se pueden usar
// quedan apagados.
export const Paso = forwardRef(function Paso({ numero, titulo, detalle, activo = true, children }, ref) {
  return (
    <section ref={ref} className={`scroll-mt-4 transition-opacity duration-300 ${activo ? '' : 'pointer-events-none opacity-35'}`}>
      <div className="mb-3 flex items-baseline gap-3">
        <span className="text-sm font-semibold text-rojo-claro">0{numero}</span>
        <h2 className="text-xl font-semibold">{titulo}</h2>
        {detalle && <span className="ml-auto truncate text-xs text-carbon-400">{detalle}</span>}
      </div>
      {children}
    </section>
  )
})

export function ElegirServicio({ servicios, elegido, alElegir }) {
  if (!servicios.length) {
    return <p className="tarjeta p-4 text-sm text-carbon-300">Por ahora no hay servicios para reservar online.</p>
  }
  return (
    <div className="grid grid-cols-1 gap-2.5" role="radiogroup" aria-label="Servicio">
      {servicios.map((servicio) => {
        const activo = elegido === servicio.id
        return (
          <button
            key={servicio.id}
            type="button"
            role="radio"
            aria-checked={activo}
            onClick={() => alElegir(servicio.id)}
            className="opcion group flex w-full items-center gap-4 px-4 py-3.5 text-left"
          >
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                activo ? 'border-carbon-950' : 'border-carbon-500'
              }`}
              aria-hidden="true"
            >
              {activo && <span className="h-2.5 w-2.5 rounded-full bg-rojo" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{servicio.nombre}</span>
              {servicio.descripcion && (
                <span className={`mt-0.5 block text-xs leading-snug ${activo ? 'text-carbon-600' : 'text-carbon-400'}`}>
                  {servicio.descripcion}
                </span>
              )}
            </span>
            <span className="shrink-0 text-right">
              <span className="cifras block text-lg font-semibold">{pesos(servicio.precio)}</span>
              <span className={`block text-xs ${activo ? 'text-carbon-600' : 'text-carbon-400'}`}>
                {duracionTexto(servicio.duracion)}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

// El mes en cuadricula, como un almanaque. Solo se puede tocar los dias que se
// atienden y que estan dentro del plazo para reservar.
export function ElegirDia({ dias, hoy, elegido, alElegir }) {
  const meses = mesesReservables(dias)
  // Arranca en el mes del dia elegido o, si no hay, en el primero con un dia abierto.
  const [mes, setMes] = useState(() => mesDe(elegido || dias.find((dia) => dia.abierto)?.fecha || hoy))
  const indice = meses.indexOf(mes)

  // Si el dia se elige solo (al tocar un servicio), el almanaque va a ese mes.
  useEffect(() => {
    if (elegido) setMes(mesDe(elegido))
  }, [elegido])

  return (
    <div className="rounded-2xl border border-carbon-700/80 bg-carbon-850 p-3 sm:p-4">
      <div className="mb-3 flex items-center justify-between">
        <BotonMes etiqueta="Mes anterior" trazo="M15 6l-6 6 6 6" disabled={indice <= 0} onClick={() => setMes(meses[indice - 1])} />
        <p className="text-sm font-semibold first-letter:uppercase" aria-live="polite">
          {nombreMes(mes)}
        </p>
        <BotonMes
          etiqueta="Mes siguiente"
          trazo="M9 6l6 6-6 6"
          disabled={indice >= meses.length - 1}
          onClick={() => setMes(meses[indice + 1])}
        />
      </div>

      <div className="mb-1.5 grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-carbon-400 sm:gap-1.5" aria-hidden="true">
        {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((dia) => (
          <span key={dia}>{dia}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-1.5" role="radiogroup" aria-label="Día">
        {calendarioDelMes(mes, dias).map((casillero, posicion) =>
          casillero ? (
            <button
              key={casillero.fecha}
              type="button"
              role="radio"
              aria-checked={elegido === casillero.fecha}
              aria-label={`${fechaLarga(casillero.fecha)}${casillero.estado === 'cerrado' ? ', cerrado' : ''}`}
              disabled={casillero.estado !== 'abierto'}
              onClick={() => alElegir(casillero.fecha)}
              className="opcion casillero cifras relative flex h-11 items-center justify-center text-[15px] font-semibold sm:h-12"
            >
              {casillero.numero}
              {casillero.fecha === hoy && (
                <span className="absolute bottom-1.5 h-1 w-1 rounded-full bg-rojo" aria-hidden="true" />
              )}
            </button>
          ) : (
            <span key={`vacio-${posicion}`} aria-hidden="true" />
          ),
        )}
      </div>
    </div>
  )
}

function BotonMes({ etiqueta, trazo, ...resto }) {
  return (
    <button type="button" aria-label={etiqueta} className="boton boton-suave h-10 w-10 p-0" {...resto}>
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
        <path d={trazo} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )
}

export function ElegirHora({ horas, cargando, error, elegida, alElegir, alReintentar }) {
  if (cargando) {
    return (
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-5" aria-busy="true" aria-label="Buscando horarios">
        {Array.from({ length: 10 }, (_, indice) => (
          <span key={indice} className="h-11 animate-pulse rounded-xl bg-carbon-850" />
        ))}
      </div>
    )
  }
  if (error) {
    return (
      <div className="tarjeta flex items-center justify-between gap-3 p-4 text-sm text-carbon-300">
        <span>{error}</span>
        <button type="button" className="boton boton-borde boton-chico" onClick={alReintentar}>
          Reintentar
        </button>
      </div>
    )
  }
  if (!horas.length) {
    return (
      <p className="tarjeta p-4 text-sm text-carbon-300">
        No quedan horarios libres este día. Probá con otro día.
      </p>
    )
  }
  return (
    <div className="grid grid-cols-1 gap-4">
      {agruparHoras(horas).map((grupo) => (
        <div key={grupo.nombre}>
          <p className="rotulo mb-2">{grupo.nombre}</p>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5" role="radiogroup" aria-label={`Horarios a la ${grupo.nombre.toLowerCase()}`}>
            {grupo.horas.map((hora) => (
              <button
                key={hora}
                type="button"
                role="radio"
                aria-checked={elegida === hora}
                onClick={() => alElegir(hora)}
                className="opcion cifras h-11 text-sm font-semibold"
              >
                {hora}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
