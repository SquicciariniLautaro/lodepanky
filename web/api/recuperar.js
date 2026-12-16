// api/recuperar.js
// "Primera vez u olvidaste tu contraseña" del panel. Vercel lo publica como
// /api/recuperar.
//
// Recibe { correo } y, si ese mail esta en la tabla "administradores", le manda
// un link para elegir la contraseña (por el mismo Gmail que los avisos). Si
// todavia no tenia usuario, se lo crea sin contraseña: asi nadie mas tiene que
// saber la suya.
//
// Siempre contesta lo mismo, sea o no administrador, para no dar pistas de que
// mails tienen acceso. Para que no se pueda llenar de mails a nadie, a cada
// usuario le sale como mucho un link cada 2 minutos.
//
// Usa las mismas variables de entorno que api/avisos.js.

import nodemailer from 'nodemailer'
import { enlaceDeClave } from '../src/servicios/clave.js'
import { armarCorreoClave } from '../src/servicios/correos.js'
import { correoValido } from '../src/servicios/formato.js'
import { clienteBase, configuracion } from './_conf.js'

const ESPERA_MS = 2 * 60 * 1000

export default async function handler(pedido, respuesta) {
  respuesta.setHeader('Cache-Control', 'no-store')
  if (pedido.method !== 'POST') {
    respuesta.setHeader('Allow', 'POST')
    return respuesta.status(405).json({ error: 'Método no permitido' })
  }

  const correo = leerCorreo(pedido.body)
  if (!correo) return respuesta.status(400).json({ error: 'Revisá el mail.' })

  const conf = configuracion()
  if (conf.faltan.length) {
    console.error(`[recuperar] Faltan variables de entorno: ${conf.faltan.join(', ')}`)
    return respuesta.status(503).json({ error: 'Los mails todavía no están configurados.' })
  }

  try {
    await mandarLink(clienteBase(conf), conf, correo)
  } catch (error) {
    console.error(`[recuperar] ${error.message || error}`)
    return respuesta.status(500).json({ error: 'No se pudo mandar el mail. Probá de nuevo en un rato.' })
  }
  return respuesta.status(200).json({ ok: true })
}

function leerCorreo(cuerpo) {
  let datos = cuerpo
  if (typeof datos === 'string') {
    try {
      datos = JSON.parse(datos)
    } catch {
      return ''
    }
  }
  const correo = String(datos?.correo || '').trim().toLowerCase()
  return correoValido(correo) ? correo : ''
}

async function mandarLink(base, conf, correo) {
  // 1. Solo los mails cargados a mano como administradores
  //    (ver supabase/migrations/20261216000000_link_de_clave.sql).
  const datos = await base.rpc('datos_link_clave', { p_correo: correo })
  if (datos.error) throw datos.error
  if (datos.data?.es_admin !== true) return
  const negocio = datos.data.negocio || {}

  // 2. Su usuario; si no tiene, se crea (confirmado y sin contraseña).
  const lista = await base.auth.admin.listUsers({ page: 1, perPage: 1000 })
  if (lista.error) throw lista.error
  let usuario = lista.data.users.find((uno) => (uno.email || '').toLowerCase() === correo)
  const primeraVez = !usuario || !usuario.last_sign_in_at
  if (!usuario) {
    const creado = await base.auth.admin.createUser({ email: correo, email_confirm: true })
    if (creado.error) throw creado.error
    usuario = creado.data.user
  }

  // 3. Un link cada 2 minutos como mucho.
  const anterior = Date.parse(usuario.app_metadata?.clave_pedida || '') || 0
  if (Date.now() - anterior < ESPERA_MS) return
  const marca = await base.auth.admin.updateUserById(usuario.id, {
    app_metadata: { ...usuario.app_metadata, clave_pedida: new Date().toISOString() },
  })
  if (marca.error) throw marca.error

  // 4. El codigo de un solo uso. La pagina lo canjea con verifyOtp.
  const link = await base.auth.admin.generateLink({ type: 'recovery', email: correo })
  if (link.error) throw link.error
  const token = link.data.properties?.hashed_token
  if (!token) throw new Error('Supabase no devolvió el código del link.')

  // 5. El mail.
  const { asunto, html, texto } = armarCorreoClave(
    { enlace: enlaceDeClave(conf.sitio, token), negocio, primeraVez },
    conf.sitio,
  )
  const transporte = nodemailer.createTransport(conf.smtp)
  try {
    await transporte.sendMail({
      from: { name: negocio.nombre || 'Lo de Panky', address: conf.smtp.auth.user },
      to: correo,
      subject: asunto,
      html,
      text: texto,
    })
  } finally {
    transporte.close()
  }
  console.log('[recuperar] Link mandado')
}
