// enlaces.js
// El link personal de un turno, con la direccion donde esta publicado el sitio.

import { enlaceDeTurno } from './servicios/whatsapp.js'

export const enlaceTurno = (codigo) => enlaceDeTurno(`${window.location.origin}${import.meta.env.BASE_URL}`, codigo)
