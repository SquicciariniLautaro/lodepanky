// publico/memoria.js
// Lo que la pagina de turnos recuerda en el celular del cliente: los codigos
// de sus turnos (para verlos y cancelarlos) y su nombre, WhatsApp y mail (para no
// escribirlos de nuevo la proxima vez). Nada de esto sale del navegador salvo
// al reservar.

const TURNOS = 'lodepanky-turnos'
const DATOS = 'lodepanky-datos'

// Si el navegador no deja guardar (privado, memoria llena), se recuerda al menos
// mientras la pagina esta abierta.
const respaldo = {}

function leer(clave, porDefecto) {
  try {
    return JSON.parse(localStorage.getItem(clave)) ?? respaldo[clave] ?? porDefecto
  } catch {
    return respaldo[clave] ?? porDefecto
  }
}

function guardar(clave, valor) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor))
    delete respaldo[clave]
  } catch {
    respaldo[clave] = valor
  }
}

export function codigosGuardados() {
  const codigos = leer(TURNOS, [])
  return Array.isArray(codigos) ? codigos.filter((codigo) => typeof codigo === 'string') : []
}

export function recordarTurno(codigo) {
  guardar(TURNOS, [codigo, ...codigosGuardados().filter((otro) => otro !== codigo)].slice(0, 10))
}

export function olvidarTurnos(codigos) {
  const sacar = new Set(codigos)
  guardar(TURNOS, codigosGuardados().filter((codigo) => !sacar.has(codigo)))
}

export function datosGuardados() {
  const datos = leer(DATOS, {})
  return {
    nombre: String(datos.nombre || ''),
    telefono: String(datos.telefono || ''),
    correo: String(datos.correo || ''),
  }
}

export function recordarDatos(nombre, telefono, correo) {
  guardar(DATOS, { nombre, telefono, correo })
}
