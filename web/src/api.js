// api.js
// Lo que la pagina de turnos le pide a Supabase SIN iniciar sesion.
// Junto con apiAdmin.js son los unicos archivos que hablan con la base.
//
// Usa fetch a secas, sin la libreria de Supabase, para que quien entra a
// sacar un turno no tenga que descargarla (con mala senal se nota). La
// libreria se carga recien con el panel.

// Datos del proyecto de Supabase (ver web/.env.ejemplo). Son publicos: lo que
// protege los datos son los permisos de la base, no esconder esta clave.
export const SUPABASE = {
  url: (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, ''),
  clave: import.meta.env.VITE_SUPABASE_CLAVE_PUBLICA || '',
}

// Modo prueba: una base de mentira dentro del navegador (ver
// pruebas/modoPrueba.js). Se prende con VITE_MODO_PRUEBA=1 (archivo
// .env.prueba): "npm run dev:prueba" en la PC y "npm run build:demo" para el
// boceto publicado en GitHub Pages. En el sitio real esa variable no existe:
// Vite escribe "false" en su lugar y descarta todo ese codigo al compilar.
export const MODO_PRUEBA = import.meta.env.VITE_MODO_PRUEBA === '1'

// Error con el mensaje para mostrar y el codigo HTTP (0 = no hubo respuesta).
export class ErrorApi extends Error {
  constructor(mensaje, estado = 0) {
    super(mensaje)
    this.estado = estado
  }
}

export const SIN_CONEXION = 'No hay conexión. Revisá la señal y probá de nuevo.'

// Llama a una funcion publica de la base: /rest/v1/rpc/NOMBRE.
async function llamarPublico(nombre, argumentos = {}) {
  // La condicion va escrita aca mismo (y no con MODO_PRUEBA) para que, al
  // compilar el sitio real, Vite vea un "false" y descarte este bloque con la
  // base de prueba que importa.
  if (import.meta.env.VITE_MODO_PRUEBA === '1') {
    const { rpcDePrueba } = await import('./pruebas/modoPrueba.js')
    try {
      return await rpcDePrueba(nombre, argumentos, { anonimo: true })
    } catch (error) {
      // P0001: un "raise exception" de nuestras funciones, ya escrito para el usuario.
      throw new ErrorApi(error.code === 'P0001' ? error.message : 'Algo falló. Probá de nuevo.', 400)
    }
  }

  if (!SUPABASE.url || !SUPABASE.clave) {
    throw new ErrorApi('Falta configurar la conexión con Supabase.')
  }

  let respuesta
  try {
    respuesta = await fetch(`${SUPABASE.url}/rest/v1/rpc/${nombre}`, {
      method: 'POST',
      headers: { apikey: SUPABASE.clave, 'Content-Type': 'application/json' },
      body: JSON.stringify(argumentos),
    })
  } catch {
    // fetch solo tira error cuando no hay red o el servidor no contesta.
    throw new ErrorApi(SIN_CONEXION)
  }

  if (!respuesta.ok) {
    let detalle = null
    try {
      detalle = await respuesta.json()
    } catch {
      // Sin cuerpo: queda el mensaje generico.
    }
    if (detalle?.code === 'P0001') throw new ErrorApi(detalle.message, respuesta.status)
    throw new ErrorApi('Algo falló. Probá de nuevo.', respuesta.status)
  }
  // Las funciones que no devuelven nada responden 204 sin cuerpo.
  return respuesta.status === 204 ? null : respuesta.json()
}

export const leerDatosPublicos = () => llamarPublico('datos_publicos')

export const leerHorariosLibres = (servicio, fecha) =>
  llamarPublico('horarios_libres', { p_servicio: servicio, p_fecha: fecha })

// Despues de reservar, cambiar o cancelar un turno, la base deja anotado el
// mail para mandar. Esto le avisa al servidor (web/api/avisos.js) que hay
// mails pendientes, para que salgan en el momento. No espera la respuesta: si
// falla, el mail sale en el proximo aviso o con el cron del dia.
export function avisarMails() {
  if (import.meta.env.VITE_MODO_PRUEBA === '1') return
  try {
    fetch('/api/avisos', { method: 'POST', keepalive: true }).catch(() => {})
  } catch {
    // Sin red: no importa, queda pendiente.
  }
}

export async function reservarTurno({ servicio, fecha, hora, nombre, telefono, correo }) {
  const turno = await llamarPublico('reservar_turno', {
    p_servicio: servicio,
    p_fecha: fecha,
    p_hora: hora,
    p_nombre: nombre,
    p_telefono: telefono,
    p_correo: correo,
  })
  avisarMails()
  return turno
}

export const leerMisTurnos = (codigos) => llamarPublico('mis_turnos', { p_codigos: codigos })

export async function cancelarMiTurno(codigo) {
  await llamarPublico('cancelar_mi_turno', { p_codigo: codigo })
  avisarMails()
}
