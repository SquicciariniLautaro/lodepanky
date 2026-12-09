// panel/Graficos.jsx
// Los dos graficos de Finanzas, hechos a mano (sin librerias, para que el
// panel cargue rapido en el celular):
//   * BarrasDelMes: lo facturado cada dia del mes.
//   * IngresosYGastos: los ultimos meses, ingresos al lado de los gastos.
// Colores validados para fondo oscuro y daltonismo: azul = ingresos, rojo = gastos.
// Cada barra muestra su valor al pasar el mouse, al tocarla o con el teclado.

import { useState } from 'react'
import { fechaPartes, nombreMes } from '../servicios/fechas.js'
import { pesos } from '../servicios/formato.js'

const COLOR_INGRESO = '#6b93f0'
const COLOR_GASTO = '#ef4452'

// Redondea el tope del eje a un numero lindo (50.000, 100.000, 200.000...).
function topeLindo(maximo) {
  if (maximo <= 0) return 1
  const potencia = 10 ** Math.floor(Math.log10(maximo))
  const paso = [1, 2, 2.5, 5, 10].find((multiplo) => multiplo * potencia >= maximo)
  return paso * potencia
}

function abreviar(monto) {
  if (monto >= 1_000_000) return `$${(monto / 1_000_000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} M`
  if (monto >= 1000) return `$${Math.round(monto / 1000)} mil`
  return pesos(monto)
}

// Lineas guia horizontales y sus montos, detras de las barras.
function Grilla({ tope }) {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {[1, 0.5].map((parte) => (
        <div key={parte} className="absolute inset-x-0 border-t border-carbon-800" style={{ bottom: `${parte * 100}%` }}>
          <span className="cifras absolute -top-2 right-0 bg-carbon-900 pl-1.5 text-[10px] leading-none text-carbon-500">
            {abreviar(tope * parte)}
          </span>
        </div>
      ))}
    </div>
  )
}

function Globo({ titulo, filas, izquierda }) {
  return (
    <div
      role="status"
      className="pointer-events-none absolute -top-2 z-10 w-max min-w-36 -translate-y-full rounded-xl border border-carbon-600 bg-carbon-800 px-3 py-2 text-xs shadow-xl"
      style={izquierda < 50 ? { left: `${izquierda}%` } : { right: `${100 - izquierda}%` }}
    >
      <p className="mb-1 text-carbon-400">{titulo}</p>
      {filas.map((fila) => (
        <p key={fila.nombre} className="flex items-center gap-2">
          <span className="h-0.5 w-3 rounded-full" style={{ background: fila.color }} aria-hidden="true" />
          <span className="cifras font-semibold text-crema">{pesos(fila.valor)}</span>
          <span className="text-carbon-400">{fila.nombre}</span>
        </p>
      ))}
    </div>
  )
}

export function BarrasDelMes({ serie, hoy }) {
  const [activo, setActivo] = useState(null)
  const tope = topeLindo(Math.max(...serie.map((dia) => dia.total)))
  const marcado = activo === null ? null : serie[activo]

  return (
    <div>
      <div className="relative h-44 pr-12">
        <Grilla tope={tope} />
        <div className="relative flex h-full items-end gap-[2px]" onMouseLeave={() => setActivo(null)}>
          {serie.map((dia, indice) => {
            const alto = (dia.total / tope) * 100
            const partes = fechaPartes(dia.fecha)
            return (
              <button
                key={dia.fecha}
                type="button"
                className="group relative flex h-full min-w-0 flex-1 cursor-default items-end outline-none"
                aria-label={`${partes.dia} ${partes.numero}: ${pesos(dia.total)}`}
                onMouseEnter={() => setActivo(indice)}
                onFocus={() => setActivo(indice)}
                onBlur={() => setActivo(null)}
                onClick={() => setActivo(indice)}
              >
                <span
                  className={`block w-full rounded-t-[4px] transition-opacity duration-150 ${
                    activo !== null && activo !== indice ? 'opacity-45' : ''
                  } ${dia.fecha > hoy ? 'opacity-25' : ''}`}
                  style={{ height: dia.total ? `max(${alto}%, 3px)` : 0, background: COLOR_INGRESO }}
                />
              </button>
            )
          })}
          {marcado && (
            <Globo
              titulo={`${marcado.fecha === hoy ? 'Hoy' : fechaPartes(marcado.fecha).dia} ${fechaPartes(marcado.fecha).numero}`}
              filas={[{ nombre: 'facturado', valor: marcado.total, color: COLOR_INGRESO }]}
              izquierda={((activo + 0.5) / serie.length) * 100}
            />
          )}
        </div>
      </div>
      {/* Eje de abajo: solo algunos dias, para que no se amontonen. */}
      <div className="mt-1.5 flex pr-12 text-[10px] text-carbon-500" aria-hidden="true">
        {serie.map((dia, indice) => (
          <span key={dia.fecha} className="cifras flex-1 text-center">
            {indice === 0 || (indice + 1) % 5 === 0 ? fechaPartes(dia.fecha).numero : ''}
          </span>
        ))}
      </div>
    </div>
  )
}

export function IngresosYGastos({ meses }) {
  const [activo, setActivo] = useState(null)
  const tope = topeLindo(Math.max(...meses.flatMap((mes) => [mes.ingresos, mes.gastos])))
  const marcado = activo === null ? null : meses[activo]

  return (
    <div>
      {/* Leyenda: el color siempre con su nombre. */}
      <div className="mb-4 flex flex-wrap gap-4 text-xs text-carbon-300">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: COLOR_INGRESO }} aria-hidden="true" />
          Ingresos
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: COLOR_GASTO }} aria-hidden="true" />
          Gastos
        </span>
      </div>
      <div className="relative h-44 pr-12">
        <Grilla tope={tope} />
        <div className="relative flex h-full items-end gap-3" onMouseLeave={() => setActivo(null)}>
          {meses.map((mes, indice) => (
            <button
              key={mes.mes}
              type="button"
              className="relative flex h-full min-w-0 flex-1 cursor-default items-end justify-center gap-[2px] outline-none"
              aria-label={`${nombreMes(mes.mes)}: ingresos ${pesos(mes.ingresos)}, gastos ${pesos(mes.gastos)}, ganancia ${pesos(mes.ganancia)}`}
              onMouseEnter={() => setActivo(indice)}
              onFocus={() => setActivo(indice)}
              onBlur={() => setActivo(null)}
              onClick={() => setActivo(indice)}
            >
              {[
                { valor: mes.ingresos, color: COLOR_INGRESO },
                { valor: mes.gastos, color: COLOR_GASTO },
              ].map((barra) => (
                <span
                  key={barra.color}
                  className={`block w-full max-w-7 rounded-t-[4px] transition-opacity duration-150 ${
                    activo !== null && activo !== indice ? 'opacity-45' : ''
                  }`}
                  style={{ height: barra.valor ? `max(${(barra.valor / tope) * 100}%, 3px)` : 0, background: barra.color }}
                />
              ))}
            </button>
          ))}
          {marcado && (
            <Globo
              titulo={nombreMes(marcado.mes)}
              filas={[
                { nombre: 'ingresos', valor: marcado.ingresos, color: COLOR_INGRESO },
                { nombre: 'gastos', valor: marcado.gastos, color: COLOR_GASTO },
                { nombre: 'ganancia', valor: marcado.ganancia, color: '#b4b4bc' },
              ]}
              izquierda={((activo + 0.5) / meses.length) * 100}
            />
          )}
        </div>
      </div>
      <div className="mt-1.5 flex gap-3 pr-12 text-[10px] text-carbon-500" aria-hidden="true">
        {meses.map((mes) => (
          <span key={mes.mes} className="flex-1 text-center capitalize">
            {nombreMes(mes.mes).slice(0, 3)}
          </span>
        ))}
      </div>
    </div>
  )
}
