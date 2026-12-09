// servicios/fechas.js
// Fechas como texto "AAAA-MM-DD" y horas como "HH:MM", igual que las manda la
// base. Se calcula siempre en UTC para que la hora del celular de quien mira
// no corra ningun dia.

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]

export const NOMBRES_DIAS = DIAS
export const NOMBRES_MESES = MESES

function aFecha(iso) {
  const [anio, mes, dia] = iso.split('-').map(Number)
  return new Date(Date.UTC(anio, mes - 1, dia))
}

function aIso(fecha) {
  return fecha.toISOString().slice(0, 10)
}

export function sumarDias(iso, dias) {
  const fecha = aFecha(iso)
  fecha.setUTCDate(fecha.getUTCDate() + dias)
  return aIso(fecha)
}

// 0 = domingo ... 6 = sabado (igual que la base).
export function diaSemana(iso) {
  return aFecha(iso).getUTCDay()
}

// Diferencia en dias entre dos fechas (b - a).
export function diasEntre(a, b) {
  return Math.round((aFecha(b) - aFecha(a)) / 86400000)
}

// "jueves 10 de diciembre"
export function fechaLarga(iso) {
  const fecha = aFecha(iso)
  return `${DIAS[fecha.getUTCDay()]} ${fecha.getUTCDate()} de ${MESES[fecha.getUTCMonth()]}`
}

// { dia: 'Jue', numero: 10, mes: 'dic' }
export function fechaPartes(iso) {
  const fecha = aFecha(iso)
  return {
    dia: DIAS_CORTOS[fecha.getUTCDay()],
    numero: fecha.getUTCDate(),
    mes: MESES[fecha.getUTCMonth()].slice(0, 3),
  }
}

// "Hoy", "Mañana" o "jueves 10 de diciembre".
export function fechaRelativa(iso, hoy) {
  const diferencia = diasEntre(hoy, iso)
  if (diferencia === 0) return 'Hoy'
  if (diferencia === 1) return 'Mañana'
  if (diferencia === -1) return 'Ayer'
  return fechaLarga(iso)
}

// "2026-12"
export function mesDe(iso) {
  return iso.slice(0, 7)
}

// "diciembre 2026"
export function nombreMes(mes) {
  const [anio, numero] = mes.split('-').map(Number)
  return `${MESES[numero - 1]} ${anio}`
}

export function sumarMeses(mes, cantidad) {
  const [anio, numero] = mes.split('-').map(Number)
  const fecha = new Date(Date.UTC(anio, numero - 1 + cantidad, 1))
  return aIso(fecha).slice(0, 7)
}

// Primer y ultimo dia de un mes "AAAA-MM".
export function rangoDelMes(mes) {
  const desde = `${mes}-01`
  const hasta = sumarDias(`${sumarMeses(mes, 1)}-01`, -1)
  return { desde, hasta }
}

// Lunes de la semana de una fecha.
export function lunesDe(iso) {
  const dia = diaSemana(iso)
  return sumarDias(iso, dia === 0 ? -6 : 1 - dia)
}

// "10:30" -> 630
export function aMinutos(hora) {
  const [horas, minutos] = hora.split(':').map(Number)
  return horas * 60 + minutos
}

// 630 -> "10:30"
export function aHora(minutos) {
  const horas = Math.floor(minutos / 60)
  return `${String(horas).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`
}

// "10:30" + 45 -> "11:15"
export function horaFin(hora, duracion) {
  return aHora(aMinutos(hora) + duracion)
}

// "1 h 30 min", "40 min"
export function duracionTexto(minutos) {
  const horas = Math.floor(minutos / 60)
  const resto = minutos % 60
  if (!horas) return `${resto} min`
  return resto ? `${horas} h ${resto} min` : `${horas} h`
}
