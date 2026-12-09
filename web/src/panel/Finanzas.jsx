// panel/Finanzas.jsx
// La contabilidad de la barberia: cuanto se facturo en el mes, cuanto se
// gasto, cuanto quedo de ganancia, y de donde sale la plata.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { eliminarMovimiento, leerFinanzas } from '../apiAdmin.js'
import { Confirmar } from '../componentes/Modal.jsx'
import { fechaPartes, mesDe, nombreMes, rangoDelMes, sumarMeses } from '../servicios/fechas.js'
import { pesos, variacion } from '../servicios/formato.js'
import { MEDIOS_PAGO, aCsv, resumirPeriodo, serieDelMes, totalesPorMes } from '../servicios/finanzas.js'
import FormMovimiento from './FormMovimiento.jsx'
import { BarrasDelMes, IngresosYGastos } from './Graficos.jsx'

const MESES_HISTORIAL = 6

export default function Finanzas({ hoy }) {
  const mesActual = mesDe(hoy)
  const [mes, setMes] = useState(mesActual)
  const [datos, setDatos] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [vuelta, setVuelta] = useState(0)
  const recargar = useCallback(() => setVuelta((n) => n + 1), [])

  const [formulario, setFormulario] = useState(null)
  const [borrando, setBorrando] = useState(null)

  // Se piden los ultimos 6 meses de una vez: el mes elegido y el historial.
  useEffect(() => {
    let vigente = true
    setCargando(true)
    leerFinanzas(`${sumarMeses(mes, -(MESES_HISTORIAL - 1))}-01`, rangoDelMes(mes).hasta)
      .then((respuesta) => {
        if (!vigente) return
        setDatos({ mes, ...respuesta })
        setError('')
      })
      .catch((fallo) => vigente && setError(fallo.message))
      .finally(() => vigente && setCargando(false))
    return () => {
      vigente = false
    }
  }, [mes, vuelta])

  const cuentas = useMemo(() => {
    if (!datos) return null
    const delMes = (lista, cual) => lista.filter((item) => mesDe(item.fecha) === cual)
    const anterior = sumarMeses(datos.mes, -1)
    // Con el mes en curso se compara contra los mismos dias del mes anterior
    // (del 1 al dia de hoy): comparar medio mes contra un mes entero engana.
    const tope = datos.mes === mesDe(hoy) ? Number(hoy.slice(8, 10)) : 31
    const hastaTope = (lista) => lista.filter((item) => Number(item.fecha.slice(8, 10)) <= tope)
    return {
      resumen: resumirPeriodo({ turnos: delMes(datos.turnos, datos.mes), movimientos: delMes(datos.movimientos, datos.mes) }),
      anterior: resumirPeriodo({
        turnos: hastaTope(delMes(datos.turnos, anterior)),
        movimientos: hastaTope(delMes(datos.movimientos, anterior)),
      }),
      tope: tope < 31 ? tope : null,
      meses: totalesPorMes(datos, datos.mes, MESES_HISTORIAL),
      movimientos: delMes(datos.movimientos, datos.mes),
      turnos: delMes(datos.turnos, datos.mes),
    }
  }, [datos, hoy])

  function descargar() {
    const archivo = new Blob([aCsv({ turnos: cuentas.turnos, movimientos: cuentas.movimientos })], { type: 'text/csv;charset=utf-8' })
    const enlace = document.createElement('a')
    enlace.href = URL.createObjectURL(archivo)
    enlace.download = `lodepanky-${datos.mes}.csv`
    enlace.click()
    setTimeout(() => URL.revokeObjectURL(enlace.href), 1000)
  }

  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="titulo-seccion mr-auto">Finanzas</h1>
        <div className="flex items-center gap-1.5">
          <button type="button" className="boton boton-suave boton-chico h-9 w-9 px-0" aria-label="Mes anterior" onClick={() => setMes(sumarMeses(mes, -1))}>
            ‹
          </button>
          <span className="w-36 text-center text-sm font-semibold capitalize">{nombreMes(mes)}</span>
          <button
            type="button"
            className="boton boton-suave boton-chico h-9 w-9 px-0"
            aria-label="Mes siguiente"
            disabled={mes >= mesActual}
            onClick={() => setMes(sumarMeses(mes, 1))}
          >
            ›
          </button>
        </div>
      </div>

      {error && !cuentas ? (
        <div className="tarjeta flex flex-col items-center gap-3 p-8 text-center text-sm text-carbon-300">
          {error}
          <button type="button" className="boton boton-crema" onClick={recargar}>
            Reintentar
          </button>
        </div>
      ) : !cuentas ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" aria-busy="true">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-2xl bg-carbon-900" />
          ))}
        </div>
      ) : (
        // Mientras recarga, se ve lo anterior un poco apagado (sin saltos).
        <div className={`grid gap-5 transition-opacity duration-200 ${cargando ? 'opacity-50' : ''}`}>
          <Resumen cuentas={cuentas} mes={datos.mes} esActual={datos.mes === mesActual} />

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <section className="tarjeta p-5">
              <h2 className="font-semibold">Facturado por día</h2>
              <p className="mb-5 text-xs text-carbon-400">Turnos atendidos en {nombreMes(datos.mes)}</p>
              <BarrasDelMes serie={serieDelMes(datos.mes, cuentas.resumen.porDia)} hoy={hoy} />
            </section>
            <section className="tarjeta p-5">
              <h2 className="font-semibold">Últimos {MESES_HISTORIAL} meses</h2>
              <p className="mb-3 text-xs text-carbon-400">Todo lo que entró y todo lo que salió</p>
              <IngresosYGastos meses={cuentas.meses} />
            </section>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <Desglose
              titulo="Por servicio"
              filas={cuentas.resumen.porServicio.map((fila) => ({
                nombre: fila.nombre,
                detalle: `${fila.cantidad} turno${fila.cantidad === 1 ? '' : 's'}`,
                total: fila.total,
              }))}
              vacio="Todavía no hay turnos atendidos este mes."
            />
            <Desglose
              titulo="Cómo entró la plata"
              filas={Object.entries(cuentas.resumen.porMedio)
                .filter(([, total]) => total > 0)
                .map(([medio, total]) => ({ nombre: MEDIOS_PAGO[medio], total }))}
              vacio="Sin ingresos este mes."
            />
            <Desglose
              titulo="Clientes que más vinieron"
              filas={cuentas.resumen.clientes.map((fila) => ({
                nombre: fila.cliente,
                detalle: `${fila.visitas} visitas`,
                total: fila.total,
              }))}
              vacio="Ningún cliente vino más de una vez este mes."
            />
          </div>

          <section className="tarjeta overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-carbon-800 px-5 py-4">
              <div className="mr-auto">
                <h2 className="font-semibold">Gastos e ingresos extra</h2>
                <p className="text-xs text-carbon-400">Alquiler, productos, luz, ventas de productos...</p>
              </div>
              <button type="button" className="boton boton-suave boton-chico" onClick={() => setFormulario({ tipo: 'ingreso' })}>
                + Ingreso
              </button>
              <button type="button" className="boton boton-rojo boton-chico" onClick={() => setFormulario({ tipo: 'gasto' })}>
                + Gasto
              </button>
            </div>
            {!cuentas.movimientos.length ? (
              <p className="px-5 py-8 text-center text-sm text-carbon-400">
                No anotaste gastos este mes. Anotalos para saber cuánto te queda de verdad.
              </p>
            ) : (
              <ul className="divide-y divide-carbon-800">
                {cuentas.movimientos.map((movimiento) => {
                  const partes = fechaPartes(movimiento.fecha)
                  return (
                    <li key={movimiento.id} className="flex items-center gap-3 px-5 py-3">
                      <span className="cifras w-10 shrink-0 text-center text-xs leading-tight text-carbon-400">
                        <span className="block text-base font-semibold text-crema">{partes.numero}</span>
                        {partes.mes}
                      </span>
                      <button
                        type="button"
                        className="min-w-0 flex-1 text-left"
                        onClick={() => setFormulario({ movimiento })}
                      >
                        <span className="block truncate text-sm font-semibold">{movimiento.categoria}</span>
                        <span className="block truncate text-xs text-carbon-400">
                          {[movimiento.detalle, MEDIOS_PAGO[movimiento.medio_pago]].filter(Boolean).join(' · ')}
                        </span>
                      </button>
                      <span
                        className={`cifras shrink-0 text-sm font-semibold ${movimiento.tipo === 'gasto' ? 'text-rojo-claro' : 'text-azul-claro'}`}
                      >
                        {movimiento.tipo === 'gasto' ? '−' : '+'}
                        {pesos(movimiento.monto)}
                      </span>
                      <button
                        type="button"
                        className="shrink-0 rounded-lg p-1.5 text-carbon-500 transition-colors hover:bg-carbon-800 hover:text-rojo-claro"
                        aria-label={`Borrar ${movimiento.categoria}`}
                        onClick={() => setBorrando(movimiento)}
                      >
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <path d="M5 7h14M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" strokeLinecap="round" />
                        </svg>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <div className="flex justify-end">
            <button type="button" className="boton boton-borde boton-chico" onClick={descargar}>
              Descargar planilla del mes (Excel)
            </button>
          </div>
        </div>
      )}

      {formulario && (
        <FormMovimiento
          movimiento={formulario.movimiento}
          tipo={formulario.tipo}
          hoy={mes === mesActual ? hoy : rangoDelMes(mes).hasta}
          alCerrar={() => setFormulario(null)}
          alGuardar={() => {
            setFormulario(null)
            recargar()
          }}
        />
      )}

      {borrando && (
        <Confirmar
          titulo="¿Borrar este movimiento?"
          textoBoton="Borrar"
          peligro
          exito="Movimiento borrado"
          alConfirmar={async () => {
            await eliminarMovimiento(borrando.id)
            recargar()
          }}
          alCerrar={() => setBorrando(null)}
        >
          {borrando.categoria} por {pesos(borrando.monto)}. No se puede deshacer.
        </Confirmar>
      )}
    </div>
  )
}

function Resumen({ cuentas, mes, esActual }) {
  const { resumen, anterior } = cuentas
  const cambio = variacion(resumen.facturado, anterior.facturado)
  const mesAnterior = nombreMes(sumarMeses(mes, -1)).split(' ')[0]
  const comparado = cuentas.tope ? `el 1 al ${cuentas.tope} de ${mesAnterior}` : mesAnterior

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      {/* Lo principal: lo facturado y la ganancia. */}
      <section className="tarjeta relative overflow-hidden p-5 sm:p-6">
        <div className="poste absolute inset-y-0 left-0 w-1" aria-hidden="true" />
        <p className="rotulo">Facturado en turnos</p>
        <p className="cifras mt-1 text-5xl font-bold tracking-tight">{pesos(resumen.facturado)}</p>
        <p className="mt-2 text-xs text-carbon-400">
          {resumen.cantidad} turno{resumen.cantidad === 1 ? '' : 's'} atendido{resumen.cantidad === 1 ? '' : 's'}
          {cambio !== null && (
            <>
              {' · '}
              <span className={cambio >= 0 ? 'text-[#5fd394]' : 'text-rojo-claro'}>
                {cambio >= 0 ? '▲' : '▼'} {Math.abs(cambio)}%
              </span>{' '}
              vs {comparado}
            </>
          )}
        </p>

        <div className="mt-5 grid grid-cols-3 gap-3 border-t border-carbon-800 pt-4">
          <Dato nombre="Otros ingresos" valor={pesos(resumen.otrosIngresos)} />
          <Dato nombre="Gastos" valor={`−${pesos(resumen.gastos)}`} />
          <Dato nombre="Te queda" valor={pesos(resumen.ganancia)} fuerte />
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3">
        <Mosaico nombre="Ticket promedio" valor={pesos(resumen.ticketPromedio)} detalle="por turno" />
        <Mosaico
          nombre="No vinieron"
          valor={String(resumen.ausentes)}
          detalle={resumen.ausentes ? `${pesos(resumen.ausentes * resumen.ticketPromedio)} perdidos aprox.` : 'ningún faltazo'}
        />
        <Mosaico
          nombre={esActual ? 'Falta atender' : 'Quedaron sin atender'}
          valor={pesos(resumen.porVenir)}
          detalle={`${resumen.cantidadPorVenir} turno${resumen.cantidadPorVenir === 1 ? '' : 's'} reservado${resumen.cantidadPorVenir === 1 ? '' : 's'}`}
        />
        <Mosaico
          nombre="Si se cumplen todos"
          valor={pesos(resumen.facturado + resumen.porVenir)}
          detalle="facturado + reservados"
        />
      </section>
    </div>
  )
}

function Dato({ nombre, valor, fuerte = false }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[11px] text-carbon-400">{nombre}</p>
      <p className={`cifras truncate font-semibold ${fuerte ? 'text-lg text-crema' : 'text-sm text-carbon-300'}`}>{valor}</p>
    </div>
  )
}

function Mosaico({ nombre, valor, detalle }) {
  return (
    <div className="tarjeta min-w-0 p-4">
      <p className="truncate text-[11px] text-carbon-400">{nombre}</p>
      <p className="cifras mt-1 truncate text-xl font-semibold">{valor}</p>
      <p className="mt-0.5 truncate text-[11px] text-carbon-500">{detalle}</p>
    </div>
  )
}

function Desglose({ titulo, filas, vacio }) {
  const maximo = Math.max(1, ...filas.map((fila) => fila.total))
  return (
    <section className="tarjeta p-5">
      <h2 className="font-semibold">{titulo}</h2>
      {!filas.length ? (
        <p className="mt-3 text-sm text-carbon-400">{vacio}</p>
      ) : (
        <ul className="mt-3 grid gap-3">
          {filas.map((fila) => (
            <li key={fila.nombre}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate">
                  {fila.nombre}
                  {fila.detalle && <span className="text-xs text-carbon-500"> · {fila.detalle}</span>}
                </span>
                <span className="cifras shrink-0 font-semibold">{pesos(fila.total)}</span>
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-carbon-800" aria-hidden="true">
                <div className="h-full rounded-full bg-azul-claro" style={{ width: `${(fila.total / maximo) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
