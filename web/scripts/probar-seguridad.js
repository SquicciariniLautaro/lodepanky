// scripts/probar-seguridad.js
// Pruebas de seguridad contra el proyecto REAL de Supabase, haciendose pasar
// por un visitante sin sesion. Se repiten cada vez que se toca un permiso.
// Uso:  npm run probar-seguridad
//
// Lee la direccion y la clave publica de web/.env.local. No crea turnos ni
// cambia datos: todos los intentos de escritura tienen que fallar.

import path from 'node:path'
import { fileURLToPath } from 'node:url'

try {
  process.loadEnvFile(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env.local'))
} catch {
  // Sin .env.local se usan las variables que ya esten definidas.
}

const url = (process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
const clave = process.env.VITE_SUPABASE_CLAVE_PUBLICA || ''
if (!url || !clave) {
  console.error('Faltan VITE_SUPABASE_URL y VITE_SUPABASE_CLAVE_PUBLICA en web/.env.local')
  process.exit(1)
}

let fallas = 0
function informar(pasa, texto, detalle = '') {
  if (!pasa) fallas += 1
  console.log(`  ${pasa ? 'ok   ' : 'FALLA'} ${texto}${detalle ? ` -> ${detalle}` : ''}`)
}

function pedir(ruta, { metodo = 'GET', cuerpo } = {}) {
  return fetch(`${url}${ruta}`, {
    method: metodo,
    headers: { apikey: clave, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  })
}

const rpc = (nombre, cuerpo = {}) => pedir(`/rest/v1/rpc/${nombre}`, { metodo: 'POST', cuerpo })

console.log(`Proyecto: ${url}\n`)

console.log('1. La pagina publica funciona y no filtra datos privados')
{
  const respuesta = await rpc('datos_publicos')
  informar(respuesta.status === 200, 'datos_publicos responde 200 sin sesion', `estado ${respuesta.status}`)
  const texto = await respuesta.text()
  for (const prohibido of ['telefono', 'cliente', 'codigo', 'monto', 'motivo', 'correo']) {
    informar(!texto.includes(`"${prohibido}"`), `no trae "${prohibido}"`)
  }
  const datos = JSON.parse(texto)
  const servicio = datos.servicios?.[0]
  if (servicio) {
    const libres = await rpc('horarios_libres', { p_servicio: servicio.id, p_fecha: datos.hoy })
    informar(libres.status === 200, 'horarios_libres responde 200', `estado ${libres.status}`)
    const lista = await libres.json()
    informar(Array.isArray(lista) && lista.every((hora) => /^\d{2}:\d{2}$/.test(hora)), 'horarios_libres solo trae horas')

    // Datos invalidos a proposito: la base los rechaza sin crear nada.
    const invalido = await rpc('reservar_turno', {
      p_servicio: servicio.id, p_fecha: datos.hoy, p_hora: '10:00', p_nombre: 'Prueba de seguridad', p_telefono: '1',
      p_correo: 'prueba@example.com',
    })
    informar(invalido.status === 400, 'reservar_turno rechaza un telefono invalido', `estado ${invalido.status}`)
  }
}

console.log('\n2. Ninguna tabla se puede leer ni tocar desde afuera')
for (const tabla of ['configuracion', 'servicios', 'horarios', 'bloqueos', 'turnos', 'movimientos', 'administradores', 'avisos', 'claves_temporales']) {
  const lectura = await pedir(`/rest/v1/${tabla}?select=*&limit=1`)
  const texto = await lectura.text()
  // Sin permiso, PostgREST contesta 401/403/404, o 200 con una lista vacia si RLS filtra todo.
  const vacia = lectura.status === 200 && texto.trim() === '[]'
  informar(lectura.status >= 400 || vacia, `no se puede leer "${tabla}"`, `estado ${lectura.status}`)
}
{
  const insertar = await pedir('/rest/v1/turnos', { metodo: 'POST', cuerpo: { fecha: '2030-01-01', hora: '10:00', cliente: 'X', servicio: 'X', precio_ars: 1, duracion_minutos: 40 } })
  informar(insertar.status >= 400, 'no se puede crear un turno salteando las reglas', `estado ${insertar.status}`)
  const cambiar = await pedir('/rest/v1/servicios?id=gt.0', { metodo: 'PATCH', cuerpo: { precio_ars: 1 } })
  const texto = await cambiar.text()
  informar(cambiar.status >= 400 || texto.trim() === '[]', 'no se pueden cambiar los precios', `estado ${cambiar.status}`)
  const borrar = await pedir('/rest/v1/turnos?id=gt.0', { metodo: 'DELETE' })
  const textoBorrar = await borrar.text()
  informar(borrar.status >= 400 || textoBorrar.trim() === '[]', 'no se pueden borrar turnos', `estado ${borrar.status}`)
}

console.log('\n3. Las funciones del panel no responden sin sesion de administrador')
for (const [nombre, cuerpo] of [
  ['es_admin', {}],
  ['agenda_datos', { p_desde: '2026-01-01', p_hasta: '2026-01-07' }],
  ['ajustes_datos', {}],
  ['finanzas_datos', { p_desde: '2026-01-01', p_hasta: '2026-01-31' }],
  ['guardar_turno', { p_id: null, p_datos: { fecha: '2030-01-01', hora: '10:00', cliente: 'X', servicio: 'X', duracion: 40, precio: 1 } }],
  ['cambiar_estado_turno', { p_id: 1, p_estado: 'cancelado' }],
  ['eliminar_turno', { p_id: 1 }],
  ['guardar_servicio', { p_id: null, p_datos: { nombre: 'X', precio: 1, duracion: 10 } }],
  ['guardar_horarios', { p_franjas: [] }],
  ['guardar_configuracion', { p_datos: { aviso: 'X' } }],
  ['guardar_movimiento', { p_id: null, p_datos: { fecha: '2030-01-01', tipo: 'gasto', categoria: 'X', monto: 1 } }],
  ['horas_libres_internas', { p_fecha: '2030-01-01', p_duracion: 40 }],
  // Las del servidor de mails: solo con la clave secreta.
  ['tomar_avisos', { p_limite: 5 }],
  ['marcar_aviso', { p_id: 1 }],
  ['encolar_recordatorios', {}],
  ['datos_link_clave', { p_correo: 'prueba@example.com' }],
  ['dar_clave_temporal', { p_correo: 'prueba@example.com', p_clave: '12345678' }],
  ['clave_cambiada', {}],
  ['estado_acceso', {}],
]) {
  const respuesta = await rpc(nombre, cuerpo)
  informar(respuesta.status >= 400, `"${nombre}" rechazada`, `estado ${respuesta.status}`)
}

console.log('\n4. No se pueden crear cuentas nuevas')
{
  const registro = await fetch(`${url}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: clave, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `prueba-${Date.now()}@example.com`, password: 'Prueba-de-seguridad-123' }),
  })
  informar(registro.status >= 400, 'el registro esta cerrado (Allow new users to sign up = apagado)', `estado ${registro.status}`)
}

console.log(fallas ? `\n${fallas} problema(s) de seguridad` : '\ntodo bien')
if (fallas) process.exit(1)
