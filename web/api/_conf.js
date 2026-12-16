// api/_conf.js
// Lo que comparten los archivos del servidor: las variables de entorno y la
// conexion a la base con la clave secreta. Empieza con "_" para que Vercel no
// lo publique como una direccion mas.
// Que es cada variable: ver el comentario al principio de api/avisos.js.

import { createClient } from '@supabase/supabase-js'

export function configuracion() {
  const entorno = process.env
  const sitio = (
    entorno.SITIO_URL ||
    (entorno.VERCEL_PROJECT_PRODUCTION_URL ? `https://${entorno.VERCEL_PROJECT_PRODUCTION_URL}` : '')
  ).replace(/\/+$/, '')
  const faltan = [
    ['VITE_SUPABASE_URL', entorno.VITE_SUPABASE_URL],
    ['SUPABASE_CLAVE_SECRETA', entorno.SUPABASE_CLAVE_SECRETA],
    ['SMTP_USUARIO', entorno.SMTP_USUARIO],
    ['SMTP_CLAVE', entorno.SMTP_CLAVE],
    ['SITIO_URL', sitio],
  ]
    .filter(([, valor]) => !valor)
    .map(([nombre]) => nombre)

  return {
    faltan,
    sitio,
    supabaseUrl: entorno.VITE_SUPABASE_URL,
    supabaseClave: entorno.SUPABASE_CLAVE_SECRETA,
    smtp: {
      host: entorno.SMTP_SERVIDOR || 'smtp.gmail.com',
      port: Number(entorno.SMTP_PUERTO) || 465,
      secure: (Number(entorno.SMTP_PUERTO) || 465) === 465,
      auth: { user: entorno.SMTP_USUARIO, pass: entorno.SMTP_CLAVE },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 20000,
    },
    cronSecreto: entorno.CRON_SECRET || '',
  }
}

// La base con la clave secreta. Solo se usa en el servidor, nunca en la pagina.
export const clienteBase = (conf) =>
  createClient(conf.supabaseUrl, conf.supabaseClave, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
