// servicios/finanzas.js
// Las cuentas del negocio: cuanto se facturo, cuanto se gasto y cuanto quedo.
//
// Regla: un turno "reservado" cuya hora ya paso cuenta como atendido y suma a
// lo facturado. Los que no vinieron (ausente) no suman. Los cancelados ni
// llegan aca (la base no los manda).

import { mesDe, rangoDelMes, sumarDias, sumarMeses } from './fechas.js'

const sumar = (lista, campo) => lista.reduce((suma, item) => suma + Number(item[campo] || 0), 0)

export const MEDIOS_PAGO = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  otro: 'Otro',
}

export const CATEGORIAS_GASTO = ['Alquiler', 'Productos', 'Servicios', 'Herramientas', 'Sueldos', 'Impuestos', 'Otros']
export const CATEGORIAS_INGRESO = ['Venta de productos', 'Propinas', 'Otros']

export function resumirPeriodo({ turnos = [], movimientos = [] }) {
  const atendidos = turnos.filter((turno) => turno.estado === 'reservado' && turno.pasado)
  const porVenir = turnos.filter((turno) => turno.estado === 'reservado' && !turno.pasado)
  const ausentes = turnos.filter((turno) => turno.estado === 'ausente')
  const ingresos = movimientos.filter((movimiento) => movimiento.tipo === 'ingreso')
  const gastos = movimientos.filter((movimiento) => movimiento.tipo === 'gasto')

  const facturado = sumar(atendidos, 'precio')
  const otrosIngresos = sumar(ingresos, 'monto')
  const totalGastos = sumar(gastos, 'monto')

  // Por servicio, de mayor a menor plata.
  const servicios = new Map()
  for (const turno of atendidos) {
    const fila = servicios.get(turno.servicio) || { nombre: turno.servicio, cantidad: 0, total: 0 }
    fila.cantidad += 1
    fila.total += Number(turno.precio)
    servicios.set(turno.servicio, fila)
  }

  // Por medio de pago: lo cobrado en turnos mas los otros ingresos.
  const porMedio = { efectivo: 0, transferencia: 0, otro: 0 }
  for (const entrada of [...atendidos.map((turno) => ({ medio: turno.medio_pago, monto: turno.precio })),
    ...ingresos.map((ingreso) => ({ medio: ingreso.medio_pago, monto: ingreso.monto }))]) {
    porMedio[entrada.medio in porMedio ? entrada.medio : 'otro'] += Number(entrada.monto)
  }

  // Gastos por categoria, de mayor a menor.
  const categorias = new Map()
  for (const gasto of gastos) categorias.set(gasto.categoria, (categorias.get(gasto.categoria) || 0) + Number(gasto.monto))

  // Facturado por dia.
  const porDia = {}
  for (const turno of atendidos) porDia[turno.fecha] = (porDia[turno.fecha] || 0) + Number(turno.precio)

  return {
    facturado,
    otrosIngresos,
    ingresos: facturado + otrosIngresos,
    gastos: totalGastos,
    ganancia: facturado + otrosIngresos - totalGastos,
    cantidad: atendidos.length,
    ausentes: ausentes.length,
    ticketPromedio: atendidos.length ? Math.round(facturado / atendidos.length) : 0,
    porVenir: sumar(porVenir, 'precio'),
    cantidadPorVenir: porVenir.length,
    porServicio: [...servicios.values()].sort((a, b) => b.total - a.total),
    porMedio,
    gastosPorCategoria: [...categorias.entries()]
      .map(([categoria, total]) => ({ categoria, total }))
      .sort((a, b) => b.total - a.total),
    porDia,
    clientes: clientesFrecuentes(atendidos),
  }
}

// Los clientes que mas vinieron (por nombre, sin importar mayusculas ni tildes).
export function clientesFrecuentes(atendidos, cantidad = 5) {
  const clientes = new Map()
  for (const turno of atendidos) {
    const clave = normalizar(turno.cliente)
    const fila = clientes.get(clave) || { cliente: turno.cliente, visitas: 0, total: 0 }
    fila.visitas += 1
    fila.total += Number(turno.precio)
    clientes.set(clave, fila)
  }
  return [...clientes.values()]
    .filter((fila) => fila.visitas > 1)
    .sort((a, b) => b.visitas - a.visitas || b.total - a.total)
    .slice(0, cantidad)
}

export function normalizar(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

// Un renglon por dia del mes con lo facturado (para el grafico de barras).
export function serieDelMes(mes, porDia) {
  const { desde, hasta } = rangoDelMes(mes)
  const serie = []
  for (let fecha = desde; fecha <= hasta; fecha = sumarDias(fecha, 1)) {
    serie.push({ fecha, total: porDia[fecha] || 0 })
  }
  return serie
}

// Los ultimos "cantidad" meses hasta "mes" inclusive, cada uno con sus totales.
export function totalesPorMes({ turnos = [], movimientos = [] }, mes, cantidad = 6) {
  const meses = []
  for (let n = cantidad - 1; n >= 0; n -= 1) meses.push(sumarMeses(mes, -n))
  return meses.map((esteMes) => {
    const resumen = resumirPeriodo({
      turnos: turnos.filter((turno) => mesDe(turno.fecha) === esteMes),
      movimientos: movimientos.filter((movimiento) => mesDe(movimiento.fecha) === esteMes),
    })
    return {
      mes: esteMes,
      facturado: resumen.facturado,
      ingresos: resumen.ingresos,
      gastos: resumen.gastos,
      ganancia: resumen.ganancia,
      cantidad: resumen.cantidad,
    }
  })
}

// Planilla para abrir en Excel: turnos atendidos y movimientos del periodo.
// Punto y coma como separador (Excel en castellano lo abre en columnas).
export function aCsv({ turnos = [], movimientos = [] }) {
  const celda = (valor) => {
    const texto = String(valor ?? '')
    return /[;"\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto
  }
  const filas = [['Fecha', 'Hora', 'Tipo', 'Concepto', 'Detalle', 'Medio de pago', 'Monto']]
  for (const turno of turnos) {
    if (turno.estado !== 'reservado' || !turno.pasado) continue
    filas.push([turno.fecha, turno.hora, 'Turno', turno.servicio, turno.cliente, MEDIOS_PAGO[turno.medio_pago] || '', turno.precio])
  }
  for (const movimiento of movimientos) {
    filas.push([
      movimiento.fecha, '', movimiento.tipo === 'gasto' ? 'Gasto' : 'Ingreso', movimiento.categoria,
      movimiento.detalle, MEDIOS_PAGO[movimiento.medio_pago] || '',
      movimiento.tipo === 'gasto' ? -Number(movimiento.monto) : Number(movimiento.monto),
    ])
  }
  const [encabezado, ...resto] = filas
  resto.sort((a, b) => `${a[0]}${a[1]}`.localeCompare(`${b[0]}${b[1]}`))
  // El BOM del principio hace que Excel lea bien las tildes.
  return `﻿${[encabezado, ...resto].map((fila) => fila.map(celda).join(';')).join('\r\n')}`
}
