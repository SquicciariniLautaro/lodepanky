// apiAdmin.js
// Todo lo que el panel le pide a Supabase. Solo lo importan los archivos del
// panel, asi que se descarga recien al entrar a /admin.
//
// El panel no escribe en las tablas: cada accion es una funcion de la base
// (ver supabase/migrations/) y aca hay un atajo por cada una. Lo que un
// usuario puede ver o cambiar lo decide la base, no este archivo.

import { createClient } from '@supabase/supabase-js'
import { ErrorApi, MODO_PRUEBA, SIN_CONEXION, SUPABASE, avisarMails } from './api.js'

// null si faltan las variables de entorno: las funciones avisan en vez de
// romper la pagina al cargar.
const supabase = SUPABASE.url && SUPABASE.clave ? createClient(SUPABASE.url, SUPABASE.clave) : null

function cliente() {
  if (!supabase) throw new ErrorApi('Falta configurar la conexión con Supabase.')
  return supabase
}

// Traduce un error de la base a un mensaje para mostrar ("code" es el codigo de Postgres).
function traducirError(error, estado) {
  // P0001: un "raise exception" de nuestras funciones; su mensaje ya esta escrito para el usuario.
  if (error.code === 'P0001') return new ErrorApi(error.message, 400)
  // 23514: no paso una regla de la tabla (un texto demasiado largo, un numero fuera de rango).
  if (error.code === '23514') return new ErrorApi('Hay un dato inválido o demasiado largo.', 400)
  // 22P02 / 22007 / 22008: un numero, fecha u hora mal escritos.
  if (['22P02', '22007', '22008', '22003'].includes(error.code)) return new ErrorApi('Hay un dato mal escrito.', 400)
  if (error.code === '42501' || estado === 401 || estado === 403) {
    return new ErrorApi('No tenés permiso para hacer eso. Volvé a iniciar sesión.', 401)
  }
  if (!estado && /fetch|network/i.test(error.message || '')) return new ErrorApi(SIN_CONEXION)
  return new ErrorApi('Algo falló. Probá de nuevo.', estado || 0)
}

// Llama a una funcion de la base y devuelve su resultado, o tira un ErrorApi.
async function llamar(nombre, argumentos = {}) {
  // Ver la nota sobre esta condicion en api.js.
  if (import.meta.env.VITE_MODO_PRUEBA === '1') {
    const { rpcDePrueba } = await import('./pruebas/modoPrueba.js')
    try {
      return await rpcDePrueba(nombre, argumentos)
    } catch (error) {
      throw traducirError(error, 400)
    }
  }

  const { data, error, status } = await cliente().rpc(nombre, argumentos)
  if (error) throw traducirError(error, status)
  return data
}

// --- Sesion ----------------------------------------------------------------

// El mismo mensaje para "ese correo no existe", "contrasena incorrecta" y
// "ese usuario no es administrador": no se dan pistas de cual fue.
const ERROR_INICIO = 'Correo o contraseña incorrectos'

// En modo prueba la "sesion" es una marca en la memoria de la pestana.
const MARCA_PRUEBA = 'sesion-de-prueba'

export async function verSesion() {
  if (MODO_PRUEBA) {
    const correo = sessionStorage.getItem(MARCA_PRUEBA)
    return correo ? { activa: true, correo } : { activa: false }
  }

  const { data, error } = await cliente().auth.getSession()
  if (error || !data.session) return { activa: false }
  return sesionSegunAcceso(data.session.user.email)
}

// Pregunta a la base si quien inicio sesion es administrador, y si entro con
// una contraseña temporal (cambiarClave: el panel le pide una nueva).
// null = no tiene acceso (y se cierra la sesion).
async function sesionSegunAcceso(correo) {
  const estado = await llamar('estado_acceso')
  if (estado === 'admin') return { activa: true, correo }
  if (estado === 'cambiar_clave') return { activa: true, correo, cambiarClave: true }
  await cliente().auth.signOut({ scope: 'local' })
  return { activa: false }
}

export async function iniciarSesion(correo, clave) {
  if (MODO_PRUEBA) {
    // Cualquier correo y contrasena entran: los datos son de mentira. Un
    // correo que empieza con "temporal" simula entrar con contraseña temporal.
    sessionStorage.setItem(MARCA_PRUEBA, correo.trim() || 'prueba@local')
    return { activa: true, correo: sessionStorage.getItem(MARCA_PRUEBA), cambiarClave: /^temporal/i.test(correo.trim()) }
  }

  const { data, error } = await cliente().auth.signInWithPassword({ email: correo.trim(), password: clave })
  if (error) {
    // 429 = Supabase corto los intentos por repetidos.
    if (error.status === 429) throw new ErrorApi('Demasiados intentos. Esperá unos minutos y volvé a probar.', 429)
    if (!error.status) throw new ErrorApi(SIN_CONEXION)
    throw new ErrorApi(ERROR_INICIO, error.status)
  }

  // La contrasena estaba bien, pero falta saber si es administrador.
  const sesion = await sesionSegunAcceso(data.user.email)
  if (!sesion.activa) throw new ErrorApi(ERROR_INICIO, 401)
  return sesion
}

// "Primera vez u olvidaste tu contraseña": el servidor (api/recuperar.js) manda
// el link por mail si el correo es de un administrador. Contesta igual si no lo
// es, asi que aca no se sabe si salio o no.
export async function pedirLinkClave(correo) {
  if (MODO_PRUEBA) return

  let respuesta
  try {
    respuesta = await fetch('/api/recuperar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ correo: correo.trim() }),
    })
  } catch {
    throw new ErrorApi(SIN_CONEXION)
  }
  if (respuesta.ok) return
  const datos = await respuesta.json().catch(() => ({}))
  throw new ErrorApi(datos.error || 'No se pudo mandar el mail. Probá de nuevo en un rato.', respuesta.status)
}

// Canjea el codigo del link (#clave=...) y guarda la contraseña nueva. Queda
// con la sesion iniciada.
export async function elegirClave(token, clave) {
  if (MODO_PRUEBA) return iniciarSesion('prueba@local', clave)

  const canje = await cliente().auth.verifyOtp({ token_hash: token, type: 'recovery' })
  if (canje.error) {
    if (!canje.error.status) throw new ErrorApi(SIN_CONEXION)
    throw new ErrorApi('Este link ya se usó o venció. Pedí uno nuevo desde "¿Primera vez u olvidaste tu contraseña?".', 401)
  }

  const correo = await guardarClaveNueva(clave)
  const sesion = await sesionSegunAcceso(correo)
  if (!sesion.activa) throw new ErrorApi('Ese mail no tiene acceso al panel.', 401)
  return sesion
}

// Entro con la contraseña temporal: guarda la nueva y ya puede usar el panel.
export async function cambiarClaveTemporal(clave) {
  if (MODO_PRUEBA) return verSesion()
  const correo = await guardarClaveNueva(clave)
  return sesionSegunAcceso(correo)
}

// Guarda la contraseña del usuario con sesion y, si tenia una temporal, la da
// por cambiada. Devuelve su correo.
async function guardarClaveNueva(clave) {
  const cambio = await cliente().auth.updateUser({ password: clave })
  if (cambio.error) {
    if (cambio.error.code === 'same_password') throw new ErrorApi('Tiene que ser distinta de la que tenías.', 422)
    if (cambio.error.code === 'weak_password') throw new ErrorApi('Esa contraseña es muy fácil. Probá con otra más larga.', 422)
    if (!cambio.error.status) throw new ErrorApi(SIN_CONEXION)
    throw new ErrorApi('No se pudo guardar la contraseña. Probá de nuevo.', cambio.error.status)
  }
  await llamar('clave_cambiada')
  return cambio.data.user.email
}

export async function cerrarSesion() {
  if (MODO_PRUEBA) {
    sessionStorage.removeItem(MARCA_PRUEBA)
    return
  }
  // scope local: cierra la sesion de este navegador, no la de otros dispositivos.
  await cliente().auth.signOut({ scope: 'local' })
}

// El panel se anota aca para enterarse cuando la sesion se cerro o vencio.
export function alVencerSesion(funcion) {
  if (MODO_PRUEBA || !supabase) return () => {}
  const { data } = supabase.auth.onAuthStateChange((evento) => {
    if (evento === 'SIGNED_OUT') funcion()
  })
  return () => data.subscription.unsubscribe()
}

// --- Agenda ----------------------------------------------------------------

export const leerAgenda = (desde, hasta) => llamar('agenda_datos', { p_desde: desde, p_hasta: hasta })

export const leerHorasLibres = (fecha, duracion, ignorar = null) =>
  llamar('horas_libres_panel', { p_fecha: fecha, p_duracion: duracion, p_ignorar: ignorar })

// Las acciones sobre turnos pueden dejar mails para el cliente: se avisa al servidor.
async function yAvisar(promesa) {
  const resultado = await promesa
  avisarMails()
  return resultado
}

export const guardarTurno = (id, datos) => yAvisar(llamar('guardar_turno', { p_id: id, p_datos: datos }))

export const cambiarEstadoTurno = (id, estado) =>
  yAvisar(llamar('cambiar_estado_turno', { p_id: id, p_estado: estado }))

export const eliminarTurno = (id) => llamar('eliminar_turno', { p_id: id })

// --- Ajustes ---------------------------------------------------------------

export const leerAjustes = () => llamar('ajustes_datos')

export const guardarServicio = (id, datos) => llamar('guardar_servicio', { p_id: id, p_datos: datos })

export const eliminarServicio = (id) => llamar('eliminar_servicio', { p_id: id })

export const guardarHorarios = (franjas) => llamar('guardar_horarios', { p_franjas: franjas })

export const guardarBloqueo = (datos) => llamar('guardar_bloqueo', { p_datos: datos })

export const eliminarBloqueo = (id) => llamar('eliminar_bloqueo', { p_id: id })

export const guardarConfiguracion = (datos) => llamar('guardar_configuracion', { p_datos: datos })

// --- Finanzas --------------------------------------------------------------

export const leerFinanzas = (desde, hasta) => llamar('finanzas_datos', { p_desde: desde, p_hasta: hasta })

export const guardarMovimiento = (id, datos) => llamar('guardar_movimiento', { p_id: id, p_datos: datos })

export const eliminarMovimiento = (id) => llamar('eliminar_movimiento', { p_id: id })
