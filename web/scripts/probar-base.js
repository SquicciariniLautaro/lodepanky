// scripts/probar-base.js
// Prueba las migraciones, los permisos y las reglas de la agenda SIN tocar
// Supabase.
// Uso:  npm run probar-base
//
// Levanta un Postgres en memoria (ver src/pruebas/baseLocal.js), le aplica los
// archivos de supabase/migrations/ y los datos de prueba, y despues se hace
// pasar por cada tipo de usuario: un visitante, un administrador, alguien con
// sesion que no es administrador y alguien con el correo sin confirmar.

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { ADMIN_DE_PRUEBA as ADMIN, crearBaseLocal } from '../src/pruebas/baseLocal.js'
import { resumirPeriodo } from '../src/servicios/finanzas.js'

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'supabase')
const carpeta = path.join(raiz, 'migrations')
const archivos = fs.readdirSync(carpeta).filter((nombre) => nombre.endsWith('.sql')).sort()
const migraciones = archivos.map((archivo) => fs.readFileSync(path.join(carpeta, archivo), 'utf8'))

const AJENO = '22222222-2222-2222-2222-222222222222'
const SIN_CONFIRMAR = '33333333-3333-3333-3333-333333333333'

// Las migraciones se aplican DOS veces: tienen que aguantarlo sin romperse ni duplicar nada.
const { base, como, rpc } = await crearBaseLocal({
  PGlite,
  migraciones: [...migraciones, ...migraciones],
  semilla: `
    ${fs.readFileSync(path.join(raiz, 'datos_prueba.sql'), 'utf8')}
    insert into public.administradores (correo) values ('panky@example.com'), ('otro.admin@example.com');
    insert into auth.users (id, email, email_confirmed_at) values
      ('${ADMIN}', 'Panky@Example.com', now()),
      ('${AJENO}', 'curioso@example.com', now()),
      ('${SIN_CONFIRMAR}', 'otro.admin@example.com', null);
  `,
})
console.log(`migraciones aplicadas (dos veces): ${archivos.join(', ')}`)

const admin = (nombre, argumentos) => rpc(nombre, argumentos, { usuario: ADMIN })
const sql = async (texto, parametros) => (await base.query(texto, parametros)).rows
const rechaza = (promesa, patron) => assert.rejects(promesa, patron)

let fallas = 0
async function probar(nombre, prueba) {
  try {
    await prueba()
    console.log(`  ok    ${nombre}`)
  } catch (error) {
    fallas += 1
    console.log(`  FALLA ${nombre}`)
    console.log(`        ${String(error.message).split('\n').join('\n        ')}`)
  }
}

const TABLAS = [
  'configuracion', 'servicios', 'horarios', 'bloqueos', 'turnos', 'movimientos', 'administradores', 'avisos', 'claves_temporales',
]

const FUNCIONES_PANEL = [
  ['agenda_datos', { p_desde: '2026-01-01', p_hasta: '2026-01-07' }],
  ['ajustes_datos', {}],
  ['horas_libres_panel', { p_fecha: '2026-01-01', p_duracion: 40 }],
  ['guardar_turno', { p_id: null, p_datos: { fecha: '2026-01-01', hora: '10:00', cliente: 'X', servicio: 'X', duracion: 40, precio: 1 } }],
  ['cambiar_estado_turno', { p_id: 1, p_estado: 'cancelado' }],
  ['eliminar_turno', { p_id: 1 }],
  ['guardar_servicio', { p_id: null, p_datos: { nombre: 'X', precio: 1, duracion: 10 } }],
  ['eliminar_servicio', { p_id: 1 }],
  ['guardar_horarios', { p_franjas: [] }],
  ['guardar_bloqueo', { p_datos: { fecha: '2026-01-01' } }],
  ['eliminar_bloqueo', { p_id: 1 }],
  ['guardar_configuracion', { p_datos: { aviso: 'hackeado' } }],
  ['finanzas_datos', { p_desde: '2026-01-01', p_hasta: '2026-01-31' }],
  ['guardar_movimiento', { p_id: null, p_datos: { fecha: '2026-01-01', tipo: 'gasto', categoria: 'X', monto: 1 } }],
  ['eliminar_movimiento', { p_id: 1 }],
]

// Un martes libre de turnos de prueba, entre 7 y 13 dias para adelante (asi
// la hora actual y la anticipacion no influyen).
const [{ martes }] = await sql(`
  select (public.ahora_local()::date + 7 + ((9 - extract(dow from public.ahora_local())::integer) % 7))::text as martes
`)
const [{ domingo }] = await sql(`select ($1::date + 5)::text as domingo`, [martes])
await sql(`delete from public.turnos where fecha = $1`, [martes])
await sql(`delete from public.bloqueos where fecha in ($1, $2)`, [martes, domingo])
const [{ id: CORTE }] = await sql(`select id from public.servicios where nombre = 'Corte'`)
const [{ id: CORTE_Y_BARBA }] = await sql(`select id from public.servicios where nombre = 'Corte y barba'`)
const libres = (servicio, fecha = martes) => rpc('horarios_libres', { p_servicio: servicio, p_fecha: fecha })
const reservar = (datos) =>
  rpc('reservar_turno', {
    p_servicio: datos.servicio ?? CORTE,
    p_fecha: datos.fecha ?? martes,
    p_hora: datos.hora,
    p_nombre: datos.nombre ?? 'Cliente de Prueba',
    p_telefono: datos.telefono ?? '5493880000001',
    // Por defecto un mail distinto por telefono, para no chocar con el limite de 2 turnos.
    p_correo: datos.correo ?? `c${String(datos.telefono ?? '5493880000001').replace(/\D/g, '')}@example.com`,
  })

// ===========================================================================
console.log('\nvisitante sin sesion')
await probar('no puede leer ni escribir ninguna tabla', async () => {
  for (const tabla of TABLAS) await rechaza(como('anon', null, `select * from public.${tabla}`), /permission denied/)
  await rechaza(como('anon', null, `insert into public.turnos (fecha) values (now())`), /permission denied/)
  await rechaza(como('anon', null, `update public.servicios set precio_ars = 1`), /permission denied/)
  await rechaza(como('anon', null, `delete from public.turnos`), /permission denied/)
})
await probar('no puede llamar a ninguna funcion del panel ni a las internas', async () => {
  await rechaza(rpc('es_admin'), /permission denied/)
  for (const [nombre, argumentos] of FUNCIONES_PANEL) await rechaza(rpc(nombre, argumentos), /permission denied/, nombre)
  await rechaza(como('anon', null, `select * from public.horas_libres_internas(current_date, 40)`), /permission denied/)
  await rechaza(como('anon', null, `select public.bloquear_dia(current_date)`), /permission denied/)
})
await probar('datos_publicos trae servicios, horarios y nada privado', async () => {
  const datos = await rpc('datos_publicos')
  assert.equal(datos.negocio.nombre, 'Lo de Panky')
  assert.deepEqual(datos.servicios.map((servicio) => [servicio.nombre, Number(servicio.precio), servicio.duracion]), [
    ['Corte', 15000, 40],
    ['Corte y barba', 17000, 45],
  ])
  assert.equal(datos.horarios.length, 11)
  const texto = JSON.stringify(datos)
  for (const prohibido of ['telefono', 'cliente', 'codigo', 'monto', 'motivo', 'correo']) {
    assert.ok(!texto.includes(`"${prohibido}"`), `no deberia mandar "${prohibido}"`)
  }
})

// ===========================================================================
console.log('\nhorarios libres')
await probar(`un martes vacio (${martes}): la grilla de cada 40 minutos`, async () => {
  const esperado = ['10:00', '10:40', '11:20', '12:00', '12:40', '17:00', '17:40', '18:20', '19:00', '19:40', '20:20', '21:00', '21:40']
  assert.deepEqual(await libres(CORTE), esperado)
  assert.deepEqual(await libres(CORTE_Y_BARBA), esperado)
})
await probar('domingo cerrado, fechas pasadas y lejanas sin horarios', async () => {
  assert.deepEqual(await libres(CORTE, domingo), [])
  const [{ ayer, lejos }] = await sql(`
    select (public.ahora_local()::date - 1)::text as ayer, (public.ahora_local()::date + 22)::text as lejos
  `)
  assert.deepEqual(await libres(CORTE, ayer), [])
  assert.deepEqual(await libres(CORTE, lejos), [])
  assert.deepEqual(await libres(999999), [])
})
await probar('hoy no ofrece horarios que ya pasaron ni dentro de la anticipacion', async () => {
  const [{ hoy, limite }] = await sql(`
    select public.ahora_local()::date::text as hoy,
           to_char(public.ahora_local() + interval '30 minutes', 'HH24:MI') as limite
  `)
  for (const hora of await libres(CORTE, hoy)) assert.ok(hora >= limite, `${hora} ya paso (limite ${limite})`)
})

// ===========================================================================
console.log('\nreservar')
let primero
await probar('reserva un turno y devuelve el codigo y los datos', async () => {
  primero = await reservar({ servicio: CORTE_Y_BARBA, hora: '10:00', nombre: '  Lucas   Pérez ', telefono: '+54 9 388 400-0001' })
  assert.match(primero.codigo, /^[0-9a-f-]{36}$/)
  assert.equal(primero.servicio, 'Corte y barba')
  assert.equal(Number(primero.precio), 17000)
  assert.equal(primero.cliente, 'Lucas Pérez')
  const [fila] = await sql(`select telefono, origen, estado, duracion_minutos from public.turnos where codigo = $1`, [primero.codigo])
  assert.deepEqual(fila, { telefono: '5493884000001', origen: 'web', estado: 'reservado', duracion_minutos: 45 })
})
await probar('despues de 45 minutos ofrece el horario justo siguiente', async () => {
  const horas = await libres(CORTE)
  assert.ok(!horas.includes('10:00') && !horas.includes('10:40'), horas.join(' '))
  assert.equal(horas[0], '10:45')
  assert.ok(horas.includes('11:20'))
})
await probar('el mismo horario no se puede reservar dos veces', async () => {
  await rechaza(reservar({ hora: '10:00', telefono: '5493880000002' }), /se acaba de ocupar/)
  await rechaza(reservar({ hora: '10:40', telefono: '5493880000002' }), /se acaba de ocupar/)
})
await probar('dos reservas al mismo tiempo para el mismo horario: entra una sola', async () => {
  const resultados = await Promise.allSettled([
    reservar({ hora: '12:00', telefono: '5493880000003' }),
    reservar({ hora: '12:00', telefono: '5493880000004' }),
  ])
  assert.deepEqual(resultados.map((resultado) => resultado.status).sort(), ['fulfilled', 'rejected'])
})
await probar('no acepta horarios fuera de la grilla ni de atencion', async () => {
  await rechaza(reservar({ hora: '09:00' }), /se acaba de ocupar/)
  await rechaza(reservar({ hora: '13:00' }), /se acaba de ocupar/)
  await rechaza(reservar({ hora: '25:99' }), /Elegí un horario/)
  await rechaza(reservar({ hora: 'diez' }), /Elegí un horario/)
  await rechaza(reservar({ hora: '10:00', fecha: domingo }), /se acaba de ocupar/)
})
await probar('valida nombre, telefono, mail, fecha y servicio', async () => {
  await rechaza(reservar({ hora: '17:00', correo: '' }), /Revisá tu mail/)
  await rechaza(reservar({ hora: '17:00', correo: 'lucas@' }), /Revisá tu mail/)
  await rechaza(reservar({ hora: '17:00', nombre: ' ' }), /Escribí tu nombre/)
  await rechaza(reservar({ hora: '17:00', nombre: 'x'.repeat(81) }), /Escribí tu nombre/)
  await rechaza(reservar({ hora: '17:00', telefono: '1234' }), /número de WhatsApp/)
  await rechaza(reservar({ hora: '17:00', fecha: '2020-01-01' }), /fecha no está disponible/)
  await rechaza(reservar({ hora: '17:00', servicio: 999999 }), /ya no está disponible/)
})
await probar('un mismo numero no puede tener mas de 2 turnos por venir', async () => {
  await reservar({ hora: '17:00', telefono: '5493880000009' })
  await reservar({ hora: '17:40', telefono: '+54 9 388 000-0009' })
  await rechaza(reservar({ hora: '18:20', telefono: '5493880000009' }), /Ya tenés 2 turnos/)
})

// ===========================================================================
console.log('\nmis turnos y cancelar')
await probar('con el codigo se ve el turno (sin telefono); sin el codigo, nada', async () => {
  const mios = await rpc('mis_turnos', { p_codigos: [primero.codigo, '00000000-0000-0000-0000-000000000000'] })
  assert.equal(mios.length, 1)
  assert.equal(mios[0].hora, '10:00')
  assert.equal(mios[0].pasado, false)
  assert.ok(!('telefono' in mios[0]))
  assert.deepEqual(await rpc('mis_turnos', { p_codigos: [] }), [])
  // El telefono de otro no sirve para ver sus turnos: solo se acepta el codigo.
  await rechaza(rpc('mis_turnos', { p_codigos: ['5493884000001'] }), /invalid input syntax for type uuid/)
})
await probar('el cliente no puede cambiar su turno por otro lado que no sea cancelarlo', async () => {
  const [{ id }] = await sql(`select id from public.turnos where codigo = $1`, [primero.codigo])
  await rechaza(como('anon', null, `update public.turnos set hora = '11:00'`), /permission denied/)
  await rechaza(rpc('cambiar_estado_turno', { p_id: id, p_estado: 'ausente' }), /permission denied/)
})
await probar('el cliente cancela su turno y el horario queda libre', async () => {
  await rpc('cancelar_mi_turno', { p_codigo: primero.codigo })
  const [fila] = await sql(`select estado, cancelado_por from public.turnos where codigo = $1`, [primero.codigo])
  assert.deepEqual(fila, { estado: 'cancelado', cancelado_por: 'cliente' })
  assert.equal((await rpc('mis_turnos', { p_codigos: [primero.codigo] }))[0].cancelado_por, 'cliente')
  assert.equal((await libres(CORTE))[0], '10:00')
  await rechaza(rpc('cancelar_mi_turno', { p_codigo: primero.codigo }), /ya estaba cancelado/)
  await rechaza(rpc('cancelar_mi_turno', { p_codigo: '00000000-0000-0000-0000-000000000000' }), /No encontramos/)
})
await probar('no se puede cancelar un turno que ya paso', async () => {
  const [{ codigo }] = await sql(`select codigo::text from public.turnos where fecha < public.ahora_local()::date and estado = 'reservado' limit 1`)
  await rechaza(rpc('cancelar_mi_turno', { p_codigo: codigo }), /ya pasó/)
})

// ===========================================================================
console.log('\nusuarios con sesion que no son administradores')
await probar('alguien que no esta en la lista no puede usar el panel', async () => {
  assert.equal(await rpc('es_admin', {}, { usuario: AJENO }), false)
  for (const [nombre, argumentos] of FUNCIONES_PANEL) {
    await rechaza(rpc(nombre, argumentos, { usuario: AJENO }), /No autorizado/, nombre)
  }
  for (const tabla of TABLAS) await rechaza(como('authenticated', AJENO, `select * from public.${tabla}`), /permission denied/)
})
await probar('un correo de administrador sin confirmar no entra', async () => {
  assert.equal(await rpc('es_admin', {}, { usuario: SIN_CONFIRMAR }), false)
  await rechaza(rpc('agenda_datos', { p_desde: martes, p_hasta: martes }, { usuario: SIN_CONFIRMAR }), /No autorizado/)
})

// ===========================================================================
console.log('\npanel del administrador')
await probar('es_admin reconoce el correo sin importar mayusculas', async () => {
  assert.equal(await admin('es_admin'), true)
})
await probar('agenda_datos trae los turnos con cliente y telefono', async () => {
  const agenda = await admin('agenda_datos', { p_desde: martes, p_hasta: martes })
  assert.ok(agenda.turnos.length >= 4)
  assert.ok(agenda.turnos.every((turno) => turno.fecha === martes && 'telefono' in turno && /^[0-9a-f-]{36}$/.test(turno.codigo)))
  assert.match(agenda.ahora, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  await rechaza(admin('agenda_datos', { p_desde: martes, p_hasta: '2099-01-01' }), /Rango de fechas inválido/)
})
let anotado
await probar('anota un turno a mano con los datos del servicio', async () => {
  anotado = await admin('guardar_turno', {
    p_id: null,
    p_datos: { fecha: martes, hora: '20:20', servicio_id: CORTE, cliente: 'Juan (WhatsApp)', telefono: '0388 15 411-2233' },
  })
  assert.equal(anotado.origen, 'panel')
  assert.equal(anotado.duracion, 40)
  assert.equal(Number(anotado.precio), 15000)
  assert.equal(anotado.telefono, '0388154112233')
  assert.ok(!(await libres(CORTE)).includes('20:20'))
})
await probar('avisa si se superpone, y con "forzar" lo guarda igual', async () => {
  const datos = { fecha: martes, hora: '20:40', servicio_id: CORTE, cliente: 'Pisado' }
  await rechaza(admin('guardar_turno', { p_id: null, p_datos: datos }), /Se superpone con el turno de Juan \(WhatsApp\) \(20:20 hs\)/)
  const forzado = await admin('guardar_turno', { p_id: null, p_datos: { ...datos, forzar: true } })
  await admin('eliminar_turno', { p_id: forzado.id })
})
await probar('edita un turno: otra hora, otra duracion y otro precio', async () => {
  const editado = await admin('guardar_turno', {
    p_id: anotado.id,
    p_datos: { fecha: martes, hora: '21:00', servicio_id: CORTE, duracion: 60, precio: 18000, cliente: 'Juan', medio_pago: 'transferencia' },
  })
  assert.deepEqual([editado.hora, editado.duracion, Number(editado.precio), editado.medio_pago], ['21:00', 60, 18000, 'transferencia'])
  // Un turno se puede mover sin chocar consigo mismo.
  await admin('guardar_turno', { p_id: anotado.id, p_datos: { fecha: martes, hora: '21:10', servicio_id: CORTE, duracion: 60, precio: 18000, cliente: 'Juan' } })
})
await probar('valida los datos del turno', async () => {
  const base = { fecha: martes, hora: '10:00', servicio: 'X', duracion: 40, precio: 1, cliente: 'X' }
  await rechaza(admin('guardar_turno', { p_id: null, p_datos: { ...base, cliente: ' ' } }), /nombre del cliente/)
  await rechaza(admin('guardar_turno', { p_id: null, p_datos: { ...base, duracion: 2 } }), /duración/)
  await rechaza(admin('guardar_turno', { p_id: null, p_datos: { ...base, hora: '23:50' } }), /medianoche/)
  await rechaza(admin('guardar_turno', { p_id: null, p_datos: { ...base, precio: -5 } }), /precio/)
  await rechaza(admin('guardar_turno', { p_id: null, p_datos: { ...base, fecha: '' } }), /Elegí el día/)
  await rechaza(admin('guardar_turno', { p_id: 999999, p_datos: base }), /ya no existe/)
})
await probar('marcar ausente, cancelar y volver a reservar', async () => {
  await admin('cambiar_estado_turno', { p_id: anotado.id, p_estado: 'ausente' })
  await admin('cambiar_estado_turno', { p_id: anotado.id, p_estado: 'cancelado' })
  let [fila] = await sql(`select estado, cancelado_por from public.turnos where id = $1`, [anotado.id])
  assert.deepEqual(fila, { estado: 'cancelado', cancelado_por: 'local' })
  // Mientras esta cancelado, otro toma su lugar: ya no se puede reactivar.
  const otro = await admin('guardar_turno', { p_id: null, p_datos: { fecha: martes, hora: '21:10', servicio: 'Corte', duracion: 40, precio: 15000, cliente: 'Otro' } })
  await rechaza(admin('cambiar_estado_turno', { p_id: anotado.id, p_estado: 'reservado' }), /ya lo tomó otro turno/)
  await admin('eliminar_turno', { p_id: otro.id })
  await admin('cambiar_estado_turno', { p_id: anotado.id, p_estado: 'reservado' })
  ;[fila] = await sql(`select estado, cancelado_por from public.turnos where id = $1`, [anotado.id])
  assert.deepEqual(fila, { estado: 'reservado', cancelado_por: null })
  await rechaza(admin('cambiar_estado_turno', { p_id: anotado.id, p_estado: 'cualquiera' }), /Estado inválido/)
})
await probar('cambiar el precio de un servicio no toca los turnos ya reservados', async () => {
  const antes = await sql(`select count(*)::int as n from public.turnos where servicio_id = $1 and precio_ars = 15000`, [CORTE])
  await admin('guardar_servicio', { p_id: CORTE, p_datos: { nombre: 'Corte', precio: 16000, duracion: 30 } })
  const despues = await sql(`select count(*)::int as n from public.turnos where servicio_id = $1 and precio_ars = 15000`, [CORTE])
  assert.equal(despues[0].n, antes[0].n)
  const nuevo = await reservar({ hora: '12:40', telefono: '5493880000077' })
  assert.deepEqual([Number(nuevo.precio), nuevo.duracion], [16000, 30])
  await admin('guardar_servicio', { p_id: CORTE, p_datos: { nombre: 'Corte', precio: 15000, duracion: 40 } })
})
await probar('un servicio oculto no se ofrece ni se puede reservar', async () => {
  await admin('guardar_servicio', { p_id: CORTE_Y_BARBA, p_datos: { nombre: 'Corte y barba', precio: 17000, duracion: 45, activo: false } })
  assert.deepEqual((await rpc('datos_publicos')).servicios.map((servicio) => servicio.nombre), ['Corte'])
  assert.deepEqual(await libres(CORTE_Y_BARBA), [])
  await rechaza(reservar({ servicio: CORTE_Y_BARBA, hora: '19:00' }), /ya no está disponible/)
  await admin('guardar_servicio', { p_id: CORTE_Y_BARBA, p_datos: { nombre: 'Corte y barba', precio: 17000, duracion: 45, activo: true } })
})
await probar('crear y borrar un servicio; los turnos quedan con su nombre', async () => {
  await admin('guardar_servicio', { p_id: null, p_datos: { nombre: 'Barba', precio: 6000, duracion: 20 } })
  const [{ id }] = await sql(`select id from public.servicios where nombre = 'Barba'`)
  const turno = await reservar({ servicio: id, hora: '19:00', telefono: '5493880000055' })
  await admin('eliminar_servicio', { p_id: id })
  const [fila] = await sql(`select servicio, servicio_id from public.turnos where codigo = $1`, [turno.codigo])
  assert.deepEqual(fila, { servicio: 'Barba', servicio_id: null })
  await rechaza(admin('guardar_servicio', { p_id: null, p_datos: { nombre: 'X', precio: 1, duracion: 1 } }), /duración/)
  await rechaza(admin('guardar_servicio', { p_id: null, p_datos: { nombre: '', precio: 1, duracion: 30 } }), /nombre del servicio/)
})
await probar('bloquear un dia entero lo cierra en la pagina', async () => {
  await admin('guardar_bloqueo', { p_datos: { fecha: martes, motivo: 'Vacaciones' } })
  assert.deepEqual(await libres(CORTE), [])
  assert.ok((await rpc('datos_publicos')).cerrados.includes(martes))
  const [{ id }] = await sql(`select id from public.bloqueos where fecha = $1`, [martes])
  await admin('eliminar_bloqueo', { p_id: id })
  assert.ok((await libres(CORTE)).length > 0)
})
await probar('bloquear un rato saca esos horarios y ofrece el de despues', async () => {
  // Otro martes, una semana despues, sin ningun turno.
  const [{ otroMartes }] = await sql(`select ($1::date + 7)::text as "otroMartes"`, [martes])
  await sql(`delete from public.turnos where fecha = $1`, [otroMartes])
  await sql(`delete from public.bloqueos where fecha = $1`, [otroMartes])
  await admin('guardar_bloqueo', { p_datos: { fecha: otroMartes, desde: '17:00', hasta: '18:00', motivo: 'Trámite' } })
  const horas = await libres(CORTE, otroMartes)
  assert.ok(!horas.includes('17:00') && !horas.includes('17:40'))
  assert.ok(horas.includes('18:00'))
  await rechaza(admin('guardar_bloqueo', { p_datos: { fecha: martes, desde: '18:00' } }), /las dos horas/)
  await rechaza(admin('guardar_bloqueo', { p_datos: { fecha: martes, desde: '18:00', hasta: '17:00' } }), /después/)
})
await probar('horarios de atencion: guardar, validar y que la agenda los use', async () => {
  const { horarios } = await admin('ajustes_datos')
  await rechaza(
    admin('guardar_horarios', { p_franjas: [{ dia: 2, desde: '10:00', hasta: '14:00' }, { dia: 2, desde: '13:00', hasta: '18:00' }] }),
    /se pisan/,
  )
  await rechaza(admin('guardar_horarios', { p_franjas: [{ dia: 2, desde: '18:00', hasta: '10:00' }] }), /después de la de apertura/)
  // Si falla, no se pierde nada: los horarios siguen como estaban.
  assert.equal((await admin('ajustes_datos')).horarios.length, horarios.length)
  await admin('guardar_horarios', { p_franjas: [{ dia: 0, desde: '10:00', hasta: '12:00' }] })
  // 11:20 + 40 minutos termina justo a las 12:00: entra.
  assert.deepEqual(await libres(CORTE, domingo), ['10:00', '10:40', '11:20'])
  assert.deepEqual(await libres(CORTE), [])
  await admin('guardar_horarios', { p_franjas: horarios })
  assert.deepEqual(await libres(CORTE, domingo), [])
})
await probar('configuracion: intervalo, aviso y whatsapp', async () => {
  await admin('guardar_configuracion', { p_datos: { intervalo_minutos: 30, aviso: 'Cerramos temprano el 24' } })
  assert.equal((await rpc('datos_publicos')).negocio.aviso, 'Cerramos temprano el 24')
  const [{ hoy }] = await sql(`select (public.ahora_local()::date + 14)::text as hoy`)
  const horas = await libres(CORTE, hoy)
  if (horas.length) assert.ok(horas.includes('10:30') || horas.includes('17:30'), horas.join(' '))
  await rechaza(admin('guardar_configuracion', { p_datos: { intervalo_minutos: 1 } }), /configuracion_intervalo/)
  // Un WhatsApp sin numeros no borra el que estaba.
  await admin('guardar_configuracion', { p_datos: { whatsapp: 'abc' } })
  assert.equal((await rpc('datos_publicos')).negocio.whatsapp, '5493885197493')
  await admin('guardar_configuracion', { p_datos: { intervalo_minutos: 40, aviso: '' } })
})

// ===========================================================================
console.log('\nfinanzas')
await probar('finanzas_datos trae turnos sin cancelados y los movimientos', async () => {
  const [{ desde, hasta }] = await sql(`
    select date_trunc('month', public.ahora_local())::date::text as desde,
           (date_trunc('month', public.ahora_local()) + interval '1 month - 1 day')::date::text as hasta
  `)
  const datos = await admin('finanzas_datos', { p_desde: desde, p_hasta: hasta })
  assert.ok(datos.turnos.length > 0)
  assert.ok(datos.turnos.every((turno) => turno.estado !== 'cancelado'))
  const resumen = resumirPeriodo(datos)
  const [{ esperado }] = await sql(`
    select coalesce(sum(precio_ars), 0)::numeric as esperado from public.turnos
     where fecha between $1 and $2 and estado = 'reservado' and fecha + hora <= public.ahora_local()
  `, [desde, hasta])
  assert.equal(resumen.facturado, Number(esperado))
  await rechaza(admin('finanzas_datos', { p_desde: '2020-01-01', p_hasta: '2026-01-01' }), /Rango/)
})
await probar('anotar, editar y borrar un gasto', async () => {
  await admin('guardar_movimiento', { p_id: null, p_datos: { fecha: martes, tipo: 'gasto', categoria: 'Productos', detalle: 'Cera', monto: 12500 } })
  const [{ id }] = await sql(`select id from public.movimientos where detalle = 'Cera'`)
  await admin('guardar_movimiento', { p_id: id, p_datos: { fecha: martes, tipo: 'ingreso', categoria: 'Venta de productos', detalle: 'Cera', monto: 9000, medio_pago: 'transferencia' } })
  const [fila] = await sql(`select tipo, monto_ars::numeric as monto, medio_pago from public.movimientos where id = $1`, [id])
  assert.deepEqual([fila.tipo, Number(fila.monto), fila.medio_pago], ['ingreso', 9000, 'transferencia'])
  await admin('eliminar_movimiento', { p_id: id })
  await rechaza(admin('guardar_movimiento', { p_id: null, p_datos: { fecha: martes, tipo: 'gasto', categoria: 'X', monto: 0 } }), /monto/)
  await rechaza(admin('guardar_movimiento', { p_id: null, p_datos: { fecha: martes, tipo: 'otro', categoria: 'X', monto: 5 } }), /gasto o un ingreso/)
})

// ===========================================================================
console.log('\navisos por mail')
const servidor = (nombre, argumentos = {}) =>
  como(
    'service_role',
    null,
    `select public.${nombre}(${Object.keys(argumentos).map((clave, i) => `${clave} => $${i + 1}`).join(', ')}) as r`,
    Object.values(argumentos),
  ).then((filas) => filas[0].r)
const avisosDe = async (codigo) =>
  await sql(`select tipo, para, estado from public.avisos where datos ->> 'codigo' = $1 order by id`, [codigo])
const [{ jueves }] = await sql(`select ($1::date + 2)::text as jueves`, [martes])
await probar('reservar anota la confirmacion al cliente y el aviso a Panky (si tiene mail)', async () => {
  await sql(`update public.configuracion set correo_avisos = ''`)
  const sinLocal = await reservar({ fecha: jueves, hora: '10:00', telefono: '5493881110001', correo: ' Lucas@Mail.com ' })
  assert.equal(sinLocal.correo, 'lucas@mail.com')
  assert.deepEqual(await avisosDe(sinLocal.codigo), [{ tipo: 'reserva', para: 'lucas@mail.com', estado: 'pendiente' }])
  await admin('guardar_configuracion', { p_datos: { correo_avisos: 'Panky@Gmail.com' } })
  const conLocal = await reservar({ fecha: jueves, hora: '10:40', telefono: '5493881110002' })
  assert.deepEqual((await avisosDe(conLocal.codigo)).map((aviso) => [aviso.tipo, aviso.para]), [
    ['reserva', 'c5493881110002@example.com'],
    ['local_nuevo', 'panky@gmail.com'],
  ])
  await rechaza(admin('guardar_configuracion', { p_datos: { correo_avisos: 'no es un mail' } }), /mail para los avisos/)
  assert.equal((await admin('ajustes_datos')).configuracion.correo_avisos, 'panky@gmail.com')
})
await probar('el mismo mail no puede tener mas de 2 turnos por venir', async () => {
  await reservar({ fecha: jueves, hora: '17:00', telefono: '5493881110011', correo: 'repetido@mail.com' })
  await reservar({ fecha: jueves, hora: '17:40', telefono: '5493881110012', correo: 'repetido@mail.com' })
  await rechaza(
    reservar({ fecha: jueves, hora: '18:20', telefono: '5493881110013', correo: 'REPETIDO@mail.com' }),
    /Ya tenés 2 turnos/,
  )
})
await probar('cancelar desde la pagina avisa al cliente y a Panky', async () => {
  const turno = await reservar({ fecha: jueves, hora: '11:20', telefono: '5493881110003' })
  await rpc('cancelar_mi_turno', { p_codigo: turno.codigo })
  assert.deepEqual(
    (await avisosDe(turno.codigo)).map((aviso) => aviso.tipo),
    ['reserva', 'local_nuevo', 'cancelado_cliente', 'local_cancelado'],
  )
})
await probar('Panky: anotar con mail confirma; cambiar hora avisa el cambio; cancelar avisa', async () => {
  const datos = { fecha: jueves, hora: '12:00', servicio_id: CORTE, cliente: 'Mario', correo: 'mario@mail.com' }
  const turno = await admin('guardar_turno', { p_id: null, p_datos: datos })
  assert.equal(turno.correo, 'mario@mail.com')
  await admin('guardar_turno', { p_id: turno.id, p_datos: { ...datos, nota: 'solo una nota' } })
  await admin('guardar_turno', { p_id: turno.id, p_datos: { ...datos, hora: '12:40' } })
  await admin('cambiar_estado_turno', { p_id: turno.id, p_estado: 'cancelado' })
  await admin('cambiar_estado_turno', { p_id: turno.id, p_estado: 'reservado' })
  const avisos = await sql(`select tipo, datos -> 'antes' as antes from public.avisos where turno_id = $1 order by id`, [turno.id])
  assert.deepEqual(avisos.map((aviso) => aviso.tipo), ['reserva', 'cambio', 'cancelado_local', 'reserva'])
  assert.deepEqual(avisos[1].antes, { fecha: jueves, hora: '12:00', servicio: 'Corte' })
})
await probar('Panky puede guardar sin avisar, y sin mail no se anota nada', async () => {
  const sinMail = await admin('guardar_turno', {
    p_id: null,
    p_datos: { fecha: jueves, hora: '13:30', servicio_id: CORTE, cliente: 'Sin mail' },
  })
  const callado = await admin('guardar_turno', {
    p_id: null,
    p_datos: { fecha: jueves, hora: '18:20', servicio_id: CORTE, cliente: 'Callado', correo: 'callado@mail.com', avisar: false },
  })
  const [{ cuantos }] = await sql(`select count(*)::int as cuantos from public.avisos where turno_id in ($1, $2)`, [sinMail.id, callado.id])
  assert.equal(cuantos, 0)
  await rechaza(
    admin('guardar_turno', { p_id: null, p_datos: { fecha: jueves, hora: '19:00', servicio_id: CORTE, cliente: 'X', correo: 'mal' } }),
    /mail del cliente/,
  )
})
await probar('el servidor toma los pendientes una sola vez y los marca', async () => {
  const tomados = await servidor('tomar_avisos', { p_limite: 50 })
  assert.ok(tomados.length >= 5, String(tomados.length))
  assert.ok(tomados.every((aviso) => aviso.para && aviso.datos.codigo && aviso.datos.negocio.nombre === 'Lo de Panky'))
  // Del turno que se cancelo ya no sale la confirmacion: solo la constancia de la cancelacion.
  const tipos = tomados.map((aviso) => aviso.tipo)
  assert.ok(tipos.includes('cancelado_cliente') && tipos.includes('local_cancelado'))
  assert.deepEqual(await servidor('tomar_avisos', { p_limite: 50 }), [])
  await servidor('marcar_aviso', { p_id: tomados[0].id })
  await servidor('marcar_aviso', { p_id: tomados[1].id, p_error: 'SMTP caido' })
  const [marcado] = await sql(`select estado from public.avisos where id = $1`, [tomados[0].id])
  assert.equal(marcado.estado, 'enviado')
  // El que fallo vuelve a estar disponible enseguida para reintentar.
  const otraVez = await servidor('tomar_avisos', { p_limite: 50 })
  assert.deepEqual(otraVez.map((aviso) => aviso.id), [tomados[1].id])
  for (const aviso of [...tomados.slice(2), ...otraVez]) await servidor('marcar_aviso', { p_id: aviso.id })
})
await probar('recordatorios: los turnos de manana con mail, uno solo por turno', async () => {
  const [{ manana }] = await sql(`select (public.ahora_local()::date + 1)::text as manana`)
  const datos = { fecha: manana, duracion: 40, servicio: 'Corte', precio: 1, avisar: false, forzar: true }
  const viejo = await admin('guardar_turno', { p_id: null, p_datos: { ...datos, hora: '23:00', cliente: 'Viejo', correo: 'viejo@mail.com' } })
  await admin('guardar_turno', { p_id: null, p_datos: { ...datos, hora: '23:10', cliente: 'Recien', correo: 'recien@mail.com' } })
  await sql(`update public.turnos set creado = now() - interval '2 days' where id = $1`, [viejo.id])
  // Los turnos de prueba de manana no tienen mail: solo cuenta el viejo.
  assert.equal(await servidor('encolar_recordatorios'), 1)
  assert.equal(await servidor('encolar_recordatorios'), 0)
  const tomados = await servidor('tomar_avisos', { p_limite: 50 })
  assert.deepEqual(tomados.map((aviso) => [aviso.tipo, aviso.para]), [['recordatorio', 'viejo@mail.com']])
})
await probar('nadie mas que el servidor ve la tabla de avisos', async () => {
  await rechaza(como('anon', null, 'select * from public.avisos'), /permission denied/)
  await rechaza(como('authenticated', ADMIN, 'select * from public.avisos'), /permission denied/)
  // Las funciones del servidor de mails: ni el visitante ni un administrador.
  for (const [nombre, argumentos] of [
    ['tomar_avisos', { p_limite: 5 }],
    ['marcar_aviso', { p_id: 1 }],
    ['encolar_recordatorios', {}],
    ['datos_link_clave', { p_correo: 'panky@example.com' }],
  ]) {
    await rechaza(rpc(nombre, argumentos), /permission denied/)
    await rechaza(admin(nombre, argumentos), /permission denied/)
  }
})

// ===========================================================================
console.log('\nlink para elegir la contraseña')
await probar('el servidor sabe quien es administrador, sin importar mayusculas ni espacios', async () => {
  const si = await servidor('datos_link_clave', { p_correo: ' Panky@Example.com ' })
  assert.equal(si.es_admin, true)
  assert.equal(si.negocio.nombre, 'Lo de Panky')
  assert.equal((await servidor('datos_link_clave', { p_correo: 'cliente@mail.com' })).es_admin, false)
  assert.equal((await servidor('datos_link_clave', { p_correo: null })).es_admin, false)
})

// ===========================================================================
console.log('\ncontraseña temporal')
await probar('estado_acceso: administrador, ajeno y sin confirmar', async () => {
  assert.equal(await admin('estado_acceso'), 'admin')
  assert.equal(await rpc('estado_acceso', {}, { usuario: AJENO }), 'sin_acceso')
  assert.equal(await rpc('estado_acceso', {}, { usuario: SIN_CONFIRMAR }), 'sin_acceso')
  await rechaza(rpc('estado_acceso'), /permission denied/)
})
await probar('con la temporal no se puede usar el panel hasta cambiarla', async () => {
  await sql(`update auth.users set encrypted_password = 'temporal-cifrada' where id = $1`, [ADMIN])
  await sql(`insert into public.claves_temporales (usuario, clave_cifrada) values ($1, 'temporal-cifrada')`, [ADMIN])
  assert.equal(await admin('estado_acceso'), 'cambiar_clave')
  assert.equal(await admin('es_admin'), false)
  await rechaza(admin('agenda_datos', { p_desde: martes, p_hasta: martes }), /No autorizado/)
  // Decir que la cambio sin cambiarla no sirve.
  await rechaza(admin('clave_cambiada'), /Primero elegí una contraseña nueva/)
  assert.equal(await admin('estado_acceso'), 'cambiar_clave')
  // La cambio de verdad (lo hace Supabase): ya entra.
  await sql(`update auth.users set encrypted_password = 'nueva-cifrada' where id = $1`, [ADMIN])
  await admin('clave_cambiada')
  assert.equal(await admin('estado_acceso'), 'admin')
  assert.ok((await admin('agenda_datos', { p_desde: martes, p_hasta: martes })).turnos.length > 0)
  // Sin temporal pendiente, llamarla no hace nada.
  await admin('clave_cambiada')
})
await probar('nadie puede darse una contraseña temporal desde afuera', async () => {
  await rechaza(rpc('dar_clave_temporal', { p_correo: 'panky@example.com', p_clave: '12345678' }), /permission denied/)
  await rechaza(admin('dar_clave_temporal', { p_correo: 'panky@example.com', p_clave: '12345678' }), /permission denied/)
  await rechaza(servidor('dar_clave_temporal', { p_correo: 'panky@example.com', p_clave: '12345678' }), /permission denied/)
})

console.log(fallas ? `\n${fallas} prueba(s) fallaron` : '\ntodo bien')
await base.close()
if (fallas) process.exit(1)
