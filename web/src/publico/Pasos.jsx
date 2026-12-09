// publico/Pasos.jsx
// Los pasos para sacar un turno: servicio, dia y hora.

import { forwardRef } from 'react'
import { agruparHoras } from '../servicios/agenda.js'
import { diasEntre, duracionTexto, fechaPartes } from '../servicios/fechas.js'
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

export function ElegirDia({ dias, hoy, elegido, alElegir }) {
  return (
    // Tira que se desliza de costado; se sale del margen para que se note que sigue.
    <div className="sin-barra -mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 sm:-mx-0 sm:px-0" role="radiogroup" aria-label="Día">
      {dias.map((dia) => {
        const partes = fechaPartes(dia.fecha)
        const diferencia = diasEntre(hoy, dia.fecha)
        const nombre = diferencia === 0 ? 'Hoy' : diferencia === 1 ? 'Mañana' : partes.dia
        return (
          <button
            key={dia.fecha}
            type="button"
            role="radio"
            aria-checked={elegido === dia.fecha}
            aria-label={`${nombre} ${partes.numero} de ${partes.mes}${dia.abierto ? '' : ', cerrado'}`}
            disabled={!dia.abierto}
            onClick={() => alElegir(dia.fecha)}
            className="opcion flex w-[4.6rem] shrink-0 snap-start flex-col items-center py-2.5"
          >
            <span className="text-[11px] font-medium tracking-wide uppercase opacity-75">{nombre}</span>
            <span className="cifras text-2xl leading-tight font-semibold">{partes.numero}</span>
            <span className="text-[11px] opacity-75">{dia.abierto ? partes.mes : 'cerrado'}</span>
          </button>
        )
      })}
    </div>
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
