// servicios/agenda.js
// Cuentas de la agenda que no necesitan la base: que dias se pueden reservar,
// como se agrupan las horas, el estado de cada turno y los huecos libres.

import { NOMBRES_DIAS, aHora, aMinutos, diaSemana, lunesDe, mesDe, rangoDelMes, sumarDias } from './fechas.js'

// Los dias que muestra la pagina de turnos, desde hoy, con si se atiende o no.
export function diasReservables({ hoy, diasAdelante, horarios, cerrados = [] }) {
  const abiertos = new Set(horarios.map((franja) => franja.dia))
  const bloqueados = new Set(cerrados)
  const dias = []
  for (let n = 0; n <= diasAdelante; n += 1) {
    const fecha = sumarDias(hoy, n)
    dias.push({ fecha, abierto: abiertos.has(diaSemana(fecha)) && !bloqueados.has(fecha) })
  }
  return dias
}

// Los meses que abarca la tira de dias reservables: ['2026-12', '2027-01'].
export function mesesReservables(dias) {
  return [...new Set(dias.map((dia) => mesDe(dia.fecha)))]
}

// Un mes en forma de cuadricula, de lunes a domingo, para elegir el dia.
// Cada casillero es null (no es de este mes) o { fecha, numero, estado }:
//   abierto  se puede elegir
//   cerrado  esta dentro del rango pero ese dia no se atiende
//   fuera    ya paso o todavia no se puede reservar tan adelante
export function calendarioDelMes(mes, dias) {
  const porFecha = new Map(dias.map((dia) => [dia.fecha, dia]))
  const { desde, hasta } = rangoDelMes(mes)
  const casilleros = []
  for (let fecha = lunesDe(desde); fecha <= hasta || casilleros.length % 7; fecha = sumarDias(fecha, 1)) {
    if (mesDe(fecha) !== mes) {
      casilleros.push(null)
      continue
    }
    const dia = porFecha.get(fecha)
    casilleros.push({
      fecha,
      numero: Number(fecha.slice(8)),
      estado: !dia ? 'fuera' : dia.abierto ? 'abierto' : 'cerrado',
    })
  }
  return casilleros
}

// Separa las horas libres en mañana, tarde y noche para mostrarlas ordenadas.
export function agruparHoras(horas) {
  const grupos = [
    { nombre: 'Mañana', horas: [] },
    { nombre: 'Tarde', horas: [] },
    { nombre: 'Noche', horas: [] },
  ]
  for (const hora of horas) {
    const minutos = aMinutos(hora)
    const grupo = minutos < 14 * 60 ? 0 : minutos < 20 * 60 ? 1 : 2
    grupos[grupo].horas.push(hora)
  }
  return grupos.filter((grupo) => grupo.horas.length)
}

// Estado de un turno a la vista del panel. "ahora" es "AAAA-MM-DDTHH:MM".
//   proximo   reservado y todavia no empezo
//   en_curso  reservado y esta pasando ahora
//   atendido  reservado y ya termino (cuenta como facturado)
//   ausente / cancelado
export function estadoDeTurno(turno, ahora) {
  if (turno.estado !== 'reservado') return turno.estado
  const inicio = `${turno.fecha}T${turno.hora}`
  const fin = `${turno.fecha}T${aHora(Math.min(aMinutos(turno.hora) + turno.duracion, 24 * 60 - 1))}`
  if (ahora < inicio) return 'proximo'
  if (ahora < fin) return 'en_curso'
  return 'atendido'
}

export const ETIQUETAS_ESTADO = {
  proximo: 'Confirmado',
  en_curso: 'En curso',
  atendido: 'Atendido',
  ausente: 'No vino',
  cancelado: 'Cancelado',
}

// Arma un dia del panel: los turnos en orden y, entre ellos, los ratos libres
// dentro del horario de atencion (para poder anotar un turno ahi).
// "ahora" ("AAAA-MM-DDTHH:MM") saca los ratos libres que ya pasaron.
export function armarDia({ fecha, turnos, horarios, bloqueos, ahora = '' }) {
  const delDia = turnos.filter((turno) => turno.fecha === fecha)
  const bloqueosDelDia = bloqueos.filter((bloqueo) => bloqueo.fecha === fecha)
  const cerradoEntero = bloqueosDelDia.find((bloqueo) => !bloqueo.desde)
  const franjas = cerradoEntero ? [] : horarios.filter((franja) => franja.dia === diaSemana(fecha))

  // Lo que ocupa lugar: turnos en pie y bloqueos de un rato.
  const ocupados = [
    ...delDia
      .filter((turno) => turno.estado === 'reservado')
      .map((turno) => ({ ini: aMinutos(turno.hora), fin: aMinutos(turno.hora) + turno.duracion })),
    ...bloqueosDelDia
      .filter((bloqueo) => bloqueo.desde)
      .map((bloqueo) => ({ ini: aMinutos(bloqueo.desde), fin: aMinutos(bloqueo.hasta) })),
  ].sort((a, b) => a.ini - b.ini)

  const libres = []
  for (const franja of franjas) {
    let cursor = aMinutos(franja.desde)
    const cierre = aMinutos(franja.hasta)
    for (const ocupado of ocupados) {
      if (ocupado.fin <= cursor || ocupado.ini >= cierre) continue
      if (ocupado.ini > cursor) libres.push({ ini: cursor, fin: ocupado.ini })
      cursor = Math.max(cursor, ocupado.fin)
    }
    if (cursor < cierre) libres.push({ ini: cursor, fin: cierre })
  }

  // Lo libre que ya paso no sirve: en dias anteriores no se muestra nada y hoy
  // se muestra desde ahora (redondeado a los 5 minutos siguientes).
  const hoy = ahora.slice(0, 10)
  const desdeAhora = !hoy || fecha > hoy ? 0 : fecha < hoy ? 24 * 60 : Math.ceil(aMinutos(ahora.slice(11, 16)) / 5) * 5
  for (const libre of libres) libre.ini = Math.max(libre.ini, desdeAhora)

  const items = [
    ...delDia.map((turno) => ({ tipo: 'turno', clave: `t${turno.id}`, minuto: aMinutos(turno.hora), turno })),
    ...bloqueosDelDia
      .filter((bloqueo) => bloqueo.desde)
      .map((bloqueo) => ({ tipo: 'bloqueo', clave: `b${bloqueo.id}`, minuto: aMinutos(bloqueo.desde), bloqueo })),
    // Huecos de menos de 10 minutos no sirven para nada: no se muestran.
    ...libres
      .filter((libre) => libre.fin - libre.ini >= 10)
      .map((libre) => ({
        tipo: 'libre',
        clave: `l${libre.ini}`,
        minuto: libre.ini,
        desde: aHora(libre.ini),
        hasta: aHora(libre.fin),
        minutos: libre.fin - libre.ini,
      })),
  ].sort((a, b) => a.minuto - b.minuto || orden(a) - orden(b))

  const activos = delDia.filter((turno) => turno.estado === 'reservado')
  return {
    fecha,
    abierto: franjas.length > 0,
    cerrado: cerradoEntero || null,
    franjas,
    items,
    cantidad: activos.length,
    total: activos.reduce((suma, turno) => suma + Number(turno.precio), 0),
  }
}

// A igual hora: primero los turnos activos, despues los cancelados, despues el resto.
function orden(item) {
  if (item.tipo === 'turno') return item.turno.estado === 'reservado' ? 0 : 1
  return 2
}

// "10:00 a 13:30 y 17:00 a 22:30" o "Cerrado".
export function textoFranjas(franjas) {
  if (!franjas.length) return 'Cerrado'
  return franjas.map((franja) => `${franja.desde} a ${franja.hasta}`).join(' y ')
}

// Los horarios de la semana agrupados para mostrarlos al publico, de lunes a
// domingo, juntando los dias seguidos que tienen el mismo horario:
// [{ dias: 'Martes a sábado', horario: '10:00 a 13:30 y 17:00 a 22:30' }, ...]
export function horariosDeLaSemana(horarios) {
  const orden = [1, 2, 3, 4, 5, 6, 0]
  const filas = []
  for (const dia of orden) {
    const texto = textoFranjas(horarios.filter((franja) => franja.dia === dia))
    const ultima = filas[filas.length - 1]
    if (ultima && ultima.horario === texto) ultima.hasta = dia
    else filas.push({ desde: dia, hasta: dia, horario: texto })
  }
  return filas.map((fila) => {
    const desde = mayuscula(NOMBRES_DIAS[fila.desde])
    // Los numeros de dia que abarca la fila (para marcar la de hoy).
    const numeros = orden.slice(orden.indexOf(fila.desde), orden.indexOf(fila.hasta) + 1)
    if (fila.desde === fila.hasta) return { dias: desde, horario: fila.horario, numeros }
    const seguidos = orden.indexOf(fila.hasta) - orden.indexOf(fila.desde) === 1
    return { dias: `${desde} ${seguidos ? 'y' : 'a'} ${NOMBRES_DIAS[fila.hasta]}`, horario: fila.horario, numeros }
  })
}

// Enlace para agregar el turno al calendario de Google del cliente.
export function enlaceCalendario(turno, negocio) {
  const inicio = `${turno.fecha.replace(/-/g, '')}T${turno.hora.replace(':', '')}00`
  const fin = `${turno.fecha.replace(/-/g, '')}T${aHora(aMinutos(turno.hora) + turno.duracion).replace(':', '')}00`
  const parametros = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${turno.servicio} en ${negocio.nombre}`,
    dates: `${inicio}/${fin}`,
    ctz: 'America/Argentina/Jujuy',
    location: negocio.direccion || '',
  })
  return `https://calendar.google.com/calendar/render?${parametros}`
}

export function enlaceMapa(direccion) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccion)}`
}

function mayuscula(texto) {
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}
