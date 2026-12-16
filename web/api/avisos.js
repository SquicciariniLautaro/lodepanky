// api/avisos.js
// El servidor de mails. Vercel lo publica como /api/avisos.
//
// Como funciona:
//   1. Cada vez que pasa algo con un turno (se reserva, se cambia, se cancela),
//      la base anota el mail para mandar en la tabla "avisos".
//   2. La pagina, apenas termina esa accion, "toca el timbre": llama a
//      /api/avisos. Este archivo toma los mails pendientes de la base y los
//      manda con nodemailer.
//   3. Una vez por dia (cron de vercel.json, ?recordatorios=1) ademas anota los
//      recordatorios de los turnos de manana y los manda.
// Si un mail no sale (se corto internet, Gmail no respondio), queda pendiente y
// se reintenta en el proximo timbre, hasta 5 veces.
//
// Cualquiera puede tocar el timbre: no recibe ningun dato de afuera, solo manda
// lo que la base ya tiene anotado, y cada mail sale una sola vez.
//
// Variables de entorno (en Vercel: Settings > Environment Variables). Las
// secretas las carga el dueno de la cuenta a mano, nunca van en el codigo:
//   VITE_SUPABASE_URL          la misma direccion que usa la pagina
//   SUPABASE_CLAVE_SECRETA     SECRETA. Supabase > Project Settings > API Keys >
//                              "secret" (sb_secret_...). Tambien la usa
//                              api/recuperar.js para el link de la contraseña.
//   SMTP_USUARIO               la cuenta de Gmail que manda los mails
//   SMTP_CLAVE                 SECRETA. "Contraseña de aplicacion" de esa cuenta
//                              de Google (no la contrasena normal).
//   SMTP_SERVIDOR, SMTP_PUERTO opcionales: por defecto smtp.gmail.com y 465.
//   SITIO_URL                  opcional: la direccion de la pagina. Si falta se
//                              usa la de produccion de Vercel.
//   CRON_SECRET                opcional: si esta, solo el cron de Vercel puede
//                              pedir los recordatorios.

import nodemailer from 'nodemailer'
import { armarCorreo } from '../src/servicios/correos.js'
import { clienteBase, configuracion } from './_conf.js'

const POR_VUELTA = 20

export default async function handler(pedido, respuesta) {
  respuesta.setHeader('Cache-Control', 'no-store')
  if (!['GET', 'POST'].includes(pedido.method)) {
    respuesta.setHeader('Allow', 'GET, POST')
    return respuesta.status(405).json({ error: 'Método no permitido' })
  }

  const conf = configuracion()
  if (conf.faltan.length) {
    // Se dice que falta, pero nunca el valor de nada.
    console.error(`[avisos] Faltan variables de entorno: ${conf.faltan.join(', ')}`)
    return respuesta.status(503).json({ error: 'Los mails todavía no están configurados.' })
  }

  const base = clienteBase(conf)

  const resultado = { recordatorios: 0, enviados: 0, fallidos: 0 }

  try {
    if (pedidoDeRecordatorios(pedido, conf)) {
      const { data, error } = await base.rpc('encolar_recordatorios')
      if (error) throw error
      resultado.recordatorios = data
    }

    const correo = nodemailer.createTransport(conf.smtp)
    // Vueltas de a POR_VUELTA hasta que no quede nada (con un tope por las dudas).
    for (let vuelta = 0; vuelta < 5; vuelta += 1) {
      const { data: avisos, error } = await base.rpc('tomar_avisos', { p_limite: POR_VUELTA })
      if (error) throw error
      if (!avisos.length) break

      for (const aviso of avisos) {
        const fallo = await mandar(correo, aviso, conf.sitio, conf.smtp.auth.user)
        const marca = await base.rpc('marcar_aviso', { p_id: aviso.id, p_error: fallo })
        if (marca.error) console.error(`[avisos] No se pudo marcar el aviso ${aviso.id}: ${marca.error.message}`)
        if (fallo) resultado.fallidos += 1
        else resultado.enviados += 1
      }
      if (avisos.length < POR_VUELTA) break
    }
    correo.close()
  } catch (error) {
    console.error(`[avisos] ${error.message || error}`)
    return respuesta.status(500).json({ error: 'No se pudieron mandar los avisos.', ...resultado })
  }

  if (resultado.enviados || resultado.fallidos || resultado.recordatorios) {
    console.log(`[avisos] ${JSON.stringify(resultado)}`)
  }
  return respuesta.status(200).json(resultado)
}

// Los recordatorios se piden con ?recordatorios=1 (lo hace el cron). Si hay
// CRON_SECRET, ademas tiene que venir la clave que manda Vercel.
function pedidoDeRecordatorios(pedido, conf) {
  const url = new URL(pedido.url, 'http://local')
  if (url.searchParams.get('recordatorios') !== '1') return false
  if (!conf.cronSecreto) return true
  return pedido.headers.authorization === `Bearer ${conf.cronSecreto}`
}

// Manda un mail. Devuelve null si salio, o el motivo si no.
async function mandar(correo, aviso, sitio, remitente) {
  try {
    const { asunto, html, texto, responderA } = armarCorreo(aviso, sitio)
    await correo.sendMail({
      from: { name: aviso.datos?.negocio?.nombre || 'Lo de Panky', address: remitente },
      to: aviso.para,
      replyTo: responderA,
      subject: asunto,
      html,
      text: texto,
    })
    return null
  } catch (error) {
    console.error(`[avisos] No salió el aviso ${aviso.id} (${aviso.tipo}): ${error.message}`)
    return String(error.message || error).slice(0, 500)
  }
}
