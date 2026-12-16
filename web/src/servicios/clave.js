// servicios/clave.js
// El link para elegir la contraseña del panel (primera vez o si se la olvidaron).
// Lo arma el servidor (web/api/recuperar.js) y lo lee el panel (ElegirClave.jsx).

export const CLAVE_MINIMA = 8

// https://lodepanky.vercel.app/admin#clave=TOKEN
// Va despues del "#" para que el codigo no quede anotado en los registros de
// ningun servidor: el navegador nunca lo manda.
export const enlaceDeClave = (sitio, token) => `${sitio}/admin#clave=${encodeURIComponent(token)}`

// Saca el codigo de "#clave=TOKEN". Devuelve '' si no hay.
export function tokenDelEnlace(hash) {
  const valor = new URLSearchParams(String(hash || '').replace(/^#/, '')).get('clave') || ''
  // Los codigos de Supabase son letras y numeros; cualquier otra cosa se ignora.
  return /^[A-Za-z0-9_-]{10,200}$/.test(valor) ? valor : ''
}

// Revisa la contraseña nueva. Devuelve el problema para mostrar, o '' si esta bien.
export function problemaDeClave(nueva, repetida) {
  if (nueva.length < CLAVE_MINIMA) return `Usá al menos ${CLAVE_MINIMA} letras o números.`
  if (nueva.length > 72) return 'Es demasiado larga: usá hasta 72 letras o números.'
  if (nueva !== repetida) return 'Las dos contraseñas no son iguales.'
  return ''
}
