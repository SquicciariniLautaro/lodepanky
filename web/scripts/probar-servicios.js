// scripts/probar-servicios.js
// Prueba las funciones puras de web/src/servicios/. No necesita base ni red.
// Uso:  npm run probar

import assert from 'node:assert/strict'
import {
  agruparHoras, armarDia, calendarioDelMes, diasReservables, enlaceCalendario, estadoDeTurno, horariosDeLaSemana,
  mesesReservables, textoFranjas,
} from '../src/servicios/agenda.js'
import {
  aHora, aMinutos, diaSemana, diasEntre, duracionTexto, fechaLarga, fechaRelativa, horaFin, lunesDe, nombreMes,
  rangoDelMes, sumarDias, sumarMeses,
} from '../src/servicios/fechas.js'
import { aCsv, clientesFrecuentes, resumirPeriodo, serieDelMes, totalesPorMes } from '../src/servicios/finanzas.js'
import { armarCorreo, armarCorreoClave, escapar } from '../src/servicios/correos.js'
import { enlaceDeClave, problemaDeClave, tokenDelEnlace } from '../src/servicios/clave.js'
import { correoValido, leerPesos, miles, pesos, variacion } from '../src/servicios/formato.js'
import {
  codigoDelEnlace, enlaceDeTurno, enlaceWhatsApp, mensajeConfirmacion, mensajeRecordatorio, mensajeReserva, numeroLegible, numeroWhatsApp, primerNombre,
} from '../src/servicios/whatsapp.js'

let pasaron = 0
let fallaron = 0
function probar(nombre, prueba) {
  try {
    prueba()
    pasaron += 1
    console.log(`  ok    ${nombre}`)
  } catch (error) {
    fallaron += 1
    console.log(`  FALLA ${nombre}`)
    console.log(`        ${error.message.split('\n').join('\n        ')}`)
  }
}

// Los horarios reales de Lo de Panky.
const HORARIOS = [
  { dia: 1, desde: '17:30', hasta: '21:30' },
  ...[2, 3, 4, 5, 6].flatMap((dia) => [
    { dia, desde: '10:00', hasta: '13:30' },
    { dia, desde: '17:00', hasta: '22:30' },
  ]),
]

console.log('\nfechas')
probar('sumar dias cruzando mes y año', () => {
  assert.equal(sumarDias('2026-12-30', 3), '2027-01-02')
  assert.equal(sumarDias('2026-03-01', -1), '2026-02-28')
})
probar('dia de la semana (0 = domingo)', () => {
  assert.equal(diaSemana('2026-12-13'), 0)
  assert.equal(diaSemana('2026-12-09'), 3)
})
probar('fechas en castellano', () => {
  assert.equal(fechaLarga('2026-12-10'), 'jueves 10 de diciembre')
  assert.equal(fechaRelativa('2026-12-09', '2026-12-09'), 'Hoy')
  assert.equal(fechaRelativa('2026-12-10', '2026-12-09'), 'Mañana')
  assert.equal(nombreMes('2026-12'), 'diciembre 2026')
})
probar('meses y rangos', () => {
  assert.equal(sumarMeses('2026-12', 1), '2027-01')
  assert.equal(sumarMeses('2026-01', -1), '2025-12')
  assert.deepEqual(rangoDelMes('2028-02'), { desde: '2028-02-01', hasta: '2028-02-29' })
  assert.equal(lunesDe('2026-12-13'), '2026-12-07')
  assert.equal(lunesDe('2026-12-07'), '2026-12-07')
  assert.equal(diasEntre('2026-12-01', '2026-12-31'), 30)
})
probar('horas y duraciones', () => {
  assert.equal(aMinutos('10:40'), 640)
  assert.equal(aHora(645), '10:45')
  assert.equal(horaFin('21:45', 45), '22:30')
  assert.equal(duracionTexto(40), '40 min')
  assert.equal(duracionTexto(90), '1 h 30 min')
  assert.equal(duracionTexto(120), '2 h')
})

console.log('\nformato')
probar('pesos argentinos', () => {
  assert.equal(pesos(15000), '$15.000')
  assert.equal(pesos(1234567.6), '$1.234.568')
  assert.equal(pesos(-500), '-$500')
  assert.equal(miles(17000), '17.000')
})
probar('leer lo que se escribe en un campo de plata', () => {
  assert.equal(leerPesos('15.000'), 15000)
  assert.equal(leerPesos('$ 17000'), 17000)
  assert.equal(leerPesos('1500,50'), 1500.5)
  assert.equal(leerPesos(''), null)
  assert.equal(leerPesos('abc'), null)
})
probar('variacion porcentual', () => {
  assert.equal(variacion(110, 100), 10)
  assert.equal(variacion(50, 0), null)
})

console.log('\nwhatsapp')
probar('normaliza celulares argentinos escritos de cualquier forma', () => {
  for (const escrito of ['388 519-7493', '0388 15 519-7493', '+54 9 388 519 7493', '5493885197493', '543885197493', '388155197493']) {
    assert.equal(numeroWhatsApp(escrito), '5493885197493', escrito)
  }
  assert.equal(numeroWhatsApp('11 2345-6789'), '5491123456789')
  assert.equal(numeroWhatsApp('011 15 2345-6789'), '5491123456789')
  assert.equal(numeroWhatsApp('12345'), '')
  assert.equal(numeroWhatsApp(''), '')
})
probar('numero legible y enlace', () => {
  assert.equal(numeroLegible('5493885197493'), '388 519-7493')
  assert.equal(enlaceWhatsApp('5493885197493', 'Hola!'), 'https://wa.me/5493885197493?text=Hola!')
  assert.equal(primerNombre('  lucas PÉREZ '), 'Lucas')
})
probar('mensajes con los datos del turno', () => {
  const turno = { cliente: 'Lucas Pérez', servicio: 'Corte', precio: 15000, fecha: '2026-12-10', hora: '10:40', duracion: 40 }
  const reserva = mensajeReserva(turno)
  assert.match(reserva, /Lucas Pérez/)
  assert.match(reserva, /Jueves 10 de diciembre a las 10:40/)
  assert.match(reserva, /\$15\.000/)
  const recordatorio = mensajeRecordatorio(turno, { nombre: 'Lo de Panky', direccion: 'Alberdi 411' })
  assert.match(recordatorio, /Hola Lucas!/)
  assert.match(recordatorio, /Alberdi 411/)
})

probar('link personal del turno: se arma, se lee y viaja en los mensajes', () => {
  const codigo = '5c918d0e-f638-45eb-a877-ef4e32b55bd8'
  const enlace = enlaceDeTurno('https://ejemplo.com/lodepanky/', codigo)
  assert.equal(enlace, `https://ejemplo.com/lodepanky/#turno=${codigo}`)
  assert.equal(codigoDelEnlace(new URL(enlace).hash), codigo)
  for (const malo of ['', '#', '#turno=', '#turno=123', `#turno=${codigo}x`, `#otro=${codigo}`, null]) assert.equal(codigoDelEnlace(malo), '')
  const turno = { cliente: 'Lucas', servicio: 'Corte', precio: 15000, fecha: '2026-12-10', hora: '10:40', duracion: 40 }
  const negocio = { nombre: 'Lo de Panky', direccion: '' }
  for (const mensaje of [mensajeReserva(turno, enlace), mensajeRecordatorio(turno, negocio, enlace), mensajeConfirmacion(turno, negocio, enlace)]) {
    assert.ok(mensaje.includes(enlace))
  }
  assert.ok(!mensajeReserva(turno).includes('Ver o cancelar'))
})

console.log('\nagenda')
probar('dias reservables: domingos y dias bloqueados cerrados', () => {
  const dias = diasReservables({ hoy: '2026-12-09', diasAdelante: 6, horarios: HORARIOS, cerrados: ['2026-12-11'] })
  assert.equal(dias.length, 7)
  assert.deepEqual(
    dias.filter((dia) => !dia.abierto).map((dia) => dia.fecha),
    ['2026-12-11', '2026-12-13'],
  )
})
probar('calendario del mes: de lunes a domingo, con abiertos, cerrados y fuera de plazo', () => {
  const dias = diasReservables({ hoy: '2026-12-29', diasAdelante: 6, horarios: HORARIOS, cerrados: ['2026-12-31'] })
  assert.deepEqual(mesesReservables(dias), ['2026-12', '2027-01'])
  // Diciembre 2026 empieza un martes y termina un jueves.
  const diciembre = calendarioDelMes('2026-12', dias)
  assert.equal(diciembre.length, 35)
  assert.equal(diciembre[0], null)
  assert.deepEqual(diciembre[1], { fecha: '2026-12-01', numero: 1, estado: 'fuera' })
  assert.deepEqual(diciembre.slice(29).map((dia) => dia && `${dia.numero} ${dia.estado}`), ['29 abierto', '30 abierto', '31 cerrado', null, null, null])
  const enero = calendarioDelMes('2027-01', dias)
  assert.equal(enero.length % 7, 0)
  assert.deepEqual(enero.filter((dia) => dia?.estado === 'abierto').map((dia) => dia.numero), [1, 2, 4])
})
probar('agrupa horas en mañana, tarde y noche', () => {
  const grupos = agruparHoras(['10:00', '13:40', '17:00', '19:59', '20:00', '22:00'])
  assert.deepEqual(grupos.map((grupo) => [grupo.nombre, grupo.horas.length]), [['Mañana', 2], ['Tarde', 2], ['Noche', 2]])
  assert.deepEqual(agruparHoras(['18:00']).map((grupo) => grupo.nombre), ['Tarde'])
})
probar('estado de un turno segun la hora', () => {
  const turno = { fecha: '2026-12-09', hora: '10:00', duracion: 40, estado: 'reservado' }
  assert.equal(estadoDeTurno(turno, '2026-12-09T09:59'), 'proximo')
  assert.equal(estadoDeTurno(turno, '2026-12-09T10:20'), 'en_curso')
  assert.equal(estadoDeTurno(turno, '2026-12-09T10:40'), 'atendido')
  assert.equal(estadoDeTurno({ ...turno, estado: 'ausente' }, '2026-12-09T09:00'), 'ausente')
})
probar('arma el dia con turnos, huecos libres y bloqueos', () => {
  const turnos = [
    { id: 1, fecha: '2026-12-10', hora: '10:00', duracion: 40, estado: 'reservado', precio: 15000 },
    { id: 2, fecha: '2026-12-10', hora: '10:40', duracion: 45, estado: 'reservado', precio: 17000 },
    { id: 3, fecha: '2026-12-10', hora: '11:25', duracion: 40, estado: 'cancelado', precio: 15000 },
    { id: 4, fecha: '2026-12-11', hora: '10:00', duracion: 40, estado: 'reservado', precio: 15000 },
  ]
  const bloqueos = [{ id: 9, fecha: '2026-12-10', desde: '12:30', hasta: '13:30', motivo: 'Trámite' }]
  const dia = armarDia({ fecha: '2026-12-10', turnos, horarios: HORARIOS, bloqueos })
  assert.equal(dia.abierto, true)
  assert.equal(dia.cantidad, 2)
  assert.equal(dia.total, 32000)
  assert.deepEqual(
    dia.items.map((item) => `${item.tipo}:${item.tipo === 'turno' ? item.turno.id : item.tipo === 'libre' ? `${item.desde}-${item.hasta}` : item.bloqueo.id}`),
    // El cancelado aparece tachado y, a la misma hora, el rato que quedo libre.
    ['turno:1', 'turno:2', 'turno:3', 'libre:11:25-12:30', 'bloqueo:9', 'libre:17:00-22:30'],
  )
})
probar('arma el dia: hoy no muestra lo libre que ya paso', () => {
  const dia = armarDia({ fecha: '2026-12-10', turnos: [], horarios: HORARIOS, bloqueos: [], ahora: '2026-12-10T18:02' })
  assert.deepEqual(dia.items.map((item) => `${item.desde}-${item.hasta}`), ['18:05-22:30'])
  const ayer = armarDia({ fecha: '2026-12-09', turnos: [], horarios: HORARIOS, bloqueos: [], ahora: '2026-12-10T18:02' })
  assert.equal(ayer.items.length, 0)
})
probar('arma el dia: cerrado entero por bloqueo', () => {
  const dia = armarDia({ fecha: '2026-12-10', turnos: [], horarios: HORARIOS, bloqueos: [{ id: 1, fecha: '2026-12-10', desde: null, hasta: null, motivo: 'Vacaciones' }] })
  assert.equal(dia.abierto, false)
  assert.equal(dia.cerrado.motivo, 'Vacaciones')
  assert.equal(dia.items.length, 0)
})
probar('horarios de la semana agrupados', () => {
  const semana = horariosDeLaSemana(HORARIOS)
  assert.deepEqual(semana.map((fila) => `${fila.dias}: ${fila.horario}`), [
    'Lunes: 17:30 a 21:30',
    'Martes a sábado: 10:00 a 13:30 y 17:00 a 22:30',
    'Domingo: Cerrado',
  ])
  assert.ok(semana[1].numeros.includes(3))
  assert.equal(textoFranjas([]), 'Cerrado')
})
probar('enlace para el calendario de Google', () => {
  const enlace = enlaceCalendario({ fecha: '2026-12-10', hora: '21:45', duracion: 45, servicio: 'Corte' }, { nombre: 'Lo de Panky', direccion: 'Alberdi 411' })
  assert.match(enlace, /dates=20261210T214500%2F20261210T223000/)
  assert.match(enlace, /ctz=America%2FArgentina%2FJujuy/)
})

console.log('\nfinanzas')
const TURNOS = [
  { fecha: '2026-12-01', hora: '10:00', servicio: 'Corte', precio: 15000, cliente: 'Lucas', estado: 'reservado', medio_pago: 'efectivo', pasado: true },
  { fecha: '2026-12-01', hora: '10:40', servicio: 'Corte y barba', precio: 17000, cliente: 'lucas ', estado: 'reservado', medio_pago: 'transferencia', pasado: true },
  { fecha: '2026-12-02', hora: '10:00', servicio: 'Corte', precio: 15000, cliente: 'Matías', estado: 'ausente', medio_pago: 'efectivo', pasado: true },
  { fecha: '2026-12-20', hora: '10:00', servicio: 'Corte', precio: 15000, cliente: 'Bruno', estado: 'reservado', medio_pago: 'efectivo', pasado: false },
  { fecha: '2026-11-15', hora: '10:00', servicio: 'Corte', precio: 14000, cliente: 'Bruno', estado: 'reservado', medio_pago: 'efectivo', pasado: true },
]
const MOVIMIENTOS = [
  { fecha: '2026-12-05', tipo: 'gasto', categoria: 'Alquiler', monto: 20000, medio_pago: 'transferencia', detalle: 'Local; diciembre' },
  { fecha: '2026-12-06', tipo: 'ingreso', categoria: 'Venta de productos', monto: 8000, medio_pago: 'efectivo', detalle: '' },
  { fecha: '2026-11-05', tipo: 'gasto', categoria: 'Alquiler', monto: 20000, medio_pago: 'efectivo', detalle: '' },
]
const DICIEMBRE = {
  turnos: TURNOS.filter((turno) => turno.fecha.startsWith('2026-12')),
  movimientos: MOVIMIENTOS.filter((movimiento) => movimiento.fecha.startsWith('2026-12')),
}
probar('resume el mes: facturado, gastos y ganancia', () => {
  const resumen = resumirPeriodo(DICIEMBRE)
  assert.equal(resumen.facturado, 32000)
  assert.equal(resumen.cantidad, 2)
  assert.equal(resumen.ausentes, 1)
  assert.equal(resumen.otrosIngresos, 8000)
  assert.equal(resumen.gastos, 20000)
  assert.equal(resumen.ganancia, 20000)
  assert.equal(resumen.ticketPromedio, 16000)
  assert.equal(resumen.porVenir, 15000)
  assert.equal(resumen.cantidadPorVenir, 1)
  assert.deepEqual(resumen.porMedio, { efectivo: 23000, transferencia: 17000, otro: 0 })
  assert.deepEqual(resumen.porServicio.map((fila) => [fila.nombre, fila.cantidad, fila.total]), [['Corte y barba', 1, 17000], ['Corte', 1, 15000]])
  assert.deepEqual(resumen.porDia, { '2026-12-01': 32000 })
})
probar('mes vacio no rompe nada', () => {
  const resumen = resumirPeriodo({})
  assert.equal(resumen.facturado, 0)
  assert.equal(resumen.ticketPromedio, 0)
})
probar('clientes frecuentes juntan nombres escritos distinto', () => {
  const atendidos = TURNOS.filter((turno) => turno.estado === 'reservado' && turno.pasado)
  // Bruno vino una sola vez: no es "frecuente".
  assert.deepEqual(clientesFrecuentes(atendidos).map((fila) => [fila.cliente, fila.visitas]), [['Lucas', 2]])
})
probar('serie del mes y totales por mes', () => {
  const serie = serieDelMes('2026-12', { '2026-12-01': 32000 })
  assert.equal(serie.length, 31)
  assert.equal(serie[0].total, 32000)
  const meses = totalesPorMes({ turnos: TURNOS, movimientos: MOVIMIENTOS }, '2026-12', 2)
  assert.deepEqual(meses.map((mes) => [mes.mes, mes.ingresos, mes.gastos, mes.ganancia]), [
    ['2026-11', 14000, 20000, -6000],
    ['2026-12', 40000, 20000, 20000],
  ])
})
probar('planilla para Excel', () => {
  const csv = aCsv(DICIEMBRE)
  assert.ok(csv.startsWith('﻿Fecha;Hora;Tipo'))
  const filas = csv.split('\r\n')
  // Encabezado + 2 turnos atendidos (sin el ausente ni el futuro) + 2 movimientos.
  assert.equal(filas.length, 5)
  assert.match(csv, /"Local; diciembre"/)
  assert.match(csv, /Gasto;Alquiler;"Local; diciembre";Transferencia;-20000/)
})

console.log('\nmails')
const SITIO = 'https://lodepanky.vercel.app'
const DATOS_MAIL = {
  codigo: '0a1b2c3d-1111-2222-3333-444455556666',
  fecha: '2026-12-22',
  hora: '10:00',
  duracion: 45,
  servicio: 'Corte y barba',
  precio: 17000,
  cliente: 'lucas <b>Pérez</b>',
  telefono: '5493884000001',
  correo: 'lucas@mail.com',
  antes: null,
  negocio: { nombre: 'Lo de Panky', direccion: 'Alberdi 411, Perico, Jujuy', whatsapp: '5493885197493' },
}
probar('mail valido', () => {
  assert.ok(correoValido(' lucas@gmail.com '))
  assert.ok(!correoValido('lucas@gmail'))
  assert.ok(!correoValido('lucas gmail.com'))
  assert.ok(!correoValido(''))
})
probar('confirmacion: asunto, datos, link personal y nombre escapado', () => {
  const mail = armarCorreo({ tipo: 'reserva', datos: DATOS_MAIL }, SITIO)
  assert.equal(mail.asunto, 'Tu turno en Lo de Panky: martes 22 de diciembre, 10:00 hs')
  assert.ok(mail.html.includes(`${SITIO}/#turno=${DATOS_MAIL.codigo}`))
  assert.ok(mail.html.includes('10:00 a 10:45 hs'))
  assert.ok(mail.html.includes('$17.000'))
  assert.ok(!mail.html.includes('<b>'), 'el nombre del cliente no entra como HTML')
  assert.match(mail.texto, /Ver o cancelar mi turno: https:\/\/lodepanky\.vercel\.app\/#turno=/)
  assert.equal(mail.responderA, undefined)
})
probar('cambio: dice como era antes', () => {
  const mail = armarCorreo(
    { tipo: 'cambio', datos: { ...DATOS_MAIL, antes: { fecha: '2026-12-21', hora: '17:00', servicio: 'Corte' } } },
    SITIO,
  )
  assert.match(mail.asunto, /ahora es el martes 22 de diciembre, 10:00 hs/)
  assert.match(mail.texto, /Ya no es el lunes 21 de diciembre, 17:00 hs \(Corte\)/)
})
probar('cancelaciones y recordatorio', () => {
  assert.match(armarCorreo({ tipo: 'cancelado_local', datos: DATOS_MAIL }, SITIO).asunto, /^Se canceló tu turno del martes 22/)
  assert.match(armarCorreo({ tipo: 'cancelado_cliente', datos: DATOS_MAIL }, SITIO).asunto, /^Cancelaste tu turno/)
  assert.equal(armarCorreo({ tipo: 'recordatorio', datos: DATOS_MAIL }, SITIO).asunto, 'Mañana tenés turno en Lo de Panky, 10:00 hs')
})
probar('aviso a Panky: datos del cliente, panel y responder al cliente', () => {
  const mail = armarCorreo({ tipo: 'local_nuevo', datos: DATOS_MAIL }, SITIO)
  assert.match(mail.asunto, /^Nuevo turno: lucas <b>Pérez<\/b>, martes 22/)
  assert.ok(mail.html.includes(`${SITIO}/admin`))
  assert.ok(mail.html.includes('388 400-0001'))
  assert.equal(mail.responderA, 'lucas@mail.com')
  assert.match(armarCorreo({ tipo: 'local_cancelado', datos: DATOS_MAIL }, SITIO).asunto, /^Canceló: /)
})
probar('escapar', () => {
  assert.equal(escapar(`<a href="x">'&'</a>`), '&#60;a href=&#34;x&#34;&#62;&#39;&#38;&#39;&#60;/a&#62;')
})

console.log('\ncontraseña del panel')
probar('link para elegir contraseña: ida y vuelta', () => {
  const enlace = enlaceDeClave(SITIO, 'abc123DEF456_-x')
  assert.equal(enlace, `${SITIO}/admin#clave=abc123DEF456_-x`)
  assert.equal(tokenDelEnlace(new URL(enlace).hash), 'abc123DEF456_-x')
})
probar('link para elegir contraseña: se ignora lo que no es un codigo', () => {
  assert.equal(tokenDelEnlace(''), '')
  assert.equal(tokenDelEnlace('#turno=ABC123'), '')
  assert.equal(tokenDelEnlace('#clave=corto'), '')
  assert.equal(tokenDelEnlace('#clave=<script>alert(1)</script>'), '')
})
probar('contraseña nueva: largo y repetida', () => {
  assert.match(problemaDeClave('1234567', '1234567'), /al menos 8/)
  assert.match(problemaDeClave('12345678', '12345679'), /no son iguales/)
  assert.match(problemaDeClave('x'.repeat(73), 'x'.repeat(73)), /demasiado larga/)
  assert.equal(problemaDeClave('panky2026', 'panky2026'), '')
})
probar('mail de la contraseña: primera vez y olvido', () => {
  const enlace = enlaceDeClave(SITIO, 'abc123DEF456')
  const primera = armarCorreoClave({ enlace, negocio: { nombre: 'Lo de Panky' }, primeraVez: true }, SITIO)
  assert.equal(primera.asunto, 'Elegí tu contraseña para el panel de Lo de Panky')
  assert.ok(primera.html.includes(enlace))
  assert.ok(primera.texto.includes(enlace))
  const olvido = armarCorreoClave({ enlace, negocio: {} }, SITIO)
  assert.equal(olvido.asunto, 'Cambiar la contraseña del panel de Lo de Panky')
})

console.log(`\n${pasaron} pasaron, ${fallaron} fallaron`)
if (fallaron) process.exit(1)
