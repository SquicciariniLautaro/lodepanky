// panel/EtiquetaEstado.jsx
// La etiqueta de color de cada estado de turno. Siempre con texto, nunca solo color.

import { ETIQUETAS_ESTADO } from '../servicios/agenda.js'

const ESTILOS = {
  proximo: 'bg-azul/15 text-azul-claro',
  en_curso: 'bg-crema text-carbon-950',
  atendido: 'bg-[#1f9d55]/15 text-[#5fd394]',
  ausente: 'bg-rojo/15 text-rojo-claro',
  cancelado: 'bg-carbon-800 text-carbon-400',
}

export function EtiquetaEstado({ estado }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${ESTILOS[estado]}`}>
      {estado === 'en_curso' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rojo" aria-hidden="true" />}
      {ETIQUETAS_ESTADO[estado]}
    </span>
  )
}
