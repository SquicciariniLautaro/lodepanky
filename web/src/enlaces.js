// enlaces.js
// El link personal de un turno, con la direccion donde esta publicado el sitio.

import { enlaceDeTurno } from './servicios/whatsapp.js'

export const enlaceTurno = (codigo) => enlaceDeTurno(`${window.location.origin}${import.meta.env.BASE_URL}`, codigo)

// Copia un texto. Si el navegador no da permiso para la forma moderna, prueba
// con la vieja (seleccionar un campo escondido y copiarlo).
export async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto)
    return
  } catch {
    // Sigue con la otra forma.
  }
  const campo = document.createElement('textarea')
  campo.value = texto
  campo.readOnly = true
  campo.style.cssText = 'position:fixed;top:0;opacity:0'
  document.body.append(campo)
  campo.select()
  const copiado = document.execCommand('copy')
  campo.remove()
  if (!copiado) throw new Error('Este navegador no deja copiar. Mandáselo con el botón de WhatsApp.')
}
