// servicios/whatsapp.js
// Numeros y mensajes de WhatsApp.

import { fechaLarga, horaFin } from './fechas.js'
import { pesos } from './formato.js'

// Pasa un celular argentino escrito de cualquier forma al formato que pide
// WhatsApp (549 + area + numero, sin el 0 ni el 15). Devuelve '' si no parece
// un numero valido.
//   "0388 15 519-7493" -> "5493885197493"
//   "388 5197493"      -> "5493885197493"
//   "+54 9 388 519 7493" -> "5493885197493"
export function numeroWhatsApp(texto) {
  let digitos = String(texto || '').replace(/\D/g, '')
  if (digitos.startsWith('549')) digitos = digitos.slice(3)
  else if (digitos.startsWith('54') && digitos.length >= 12) digitos = digitos.slice(2)
  if (digitos.startsWith('0')) digitos = digitos.slice(1)

  // Sacar el 15 que va despues del codigo de area (2, 3 o 4 cifras).
  if (digitos.length === 12) {
    for (const area of [2, 3, 4]) {
      if (digitos.slice(area, area + 2) === '15') {
        digitos = digitos.slice(0, area) + digitos.slice(area + 2)
        break
      }
    }
  }
  if (digitos.length !== 10) return ''
  return `549${digitos}`
}

// "5493885197493" -> "388 519-7493" (para mostrar).
export function numeroLegible(numero) {
  const digitos = String(numero || '').replace(/\D/g, '')
  const local = digitos.startsWith('549') ? digitos.slice(3) : digitos
  if (local.length !== 10) return digitos
  return `${local.slice(0, 3)} ${local.slice(3, 6)}-${local.slice(6)}`
}

export function enlaceWhatsApp(numero, texto = '') {
  const destino = String(numero || '').replace(/\D/g, '')
  return `https://wa.me/${destino}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`
}

// Lo que el cliente le manda a la barberia despues de reservar.
export function mensajeReserva(turno) {
  return [
    `Hola! Soy ${turno.cliente}. Saqué un turno desde la página:`,
    `• ${turno.servicio} (${pesos(turno.precio)})`,
    `• ${capitalizar(fechaLarga(turno.fecha))} a las ${turno.hora} hs`,
  ].join('\n')
}

// Lo que el cliente le manda a la barberia para mover su turno.
export function mensajeCambio(turno) {
  return `Hola! Soy ${turno.cliente}. Necesito cambiar mi turno: ${turno.servicio}, ${fechaLarga(turno.fecha)} a las ${turno.hora} hs.`
}

// Lo que la barberia le manda al cliente para recordarle el turno.
export function mensajeRecordatorio(turno, negocio) {
  return [
    `Hola ${primerNombre(turno.cliente)}! Te escribimos de ${negocio.nombre} 💈`,
    `Te recordamos tu turno: ${capitalizar(fechaLarga(turno.fecha))} a las ${turno.hora} hs (${turno.servicio}).`,
    negocio.direccion ? `📍 ${negocio.direccion}` : '',
    'Si no podés venir, avisanos así le damos el lugar a otro. ¡Gracias!',
  ]
    .filter(Boolean)
    .join('\n')
}

// Para cuando la barberia anota un turno a mano y quiere confirmarlo.
export function mensajeConfirmacion(turno, negocio) {
  return [
    `Hola ${primerNombre(turno.cliente)}! Te confirmo el turno en ${negocio.nombre} 💈`,
    `${capitalizar(fechaLarga(turno.fecha))} de ${turno.hora} a ${horaFin(turno.hora, turno.duracion)} hs · ${turno.servicio} (${pesos(turno.precio)}).`,
    negocio.direccion ? `📍 ${negocio.direccion}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

export function primerNombre(nombre) {
  const primero = String(nombre || '').trim().split(/\s+/)[0] || ''
  return capitalizar(primero.toLowerCase())
}

export function capitalizar(texto) {
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}
