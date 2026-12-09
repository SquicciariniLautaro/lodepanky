// publico/MisTurnos.jsx
// Los proximos turnos que este cliente saco desde este celular, con la opcion
// de cancelarlos. Si no tiene ninguno, no se muestra nada.

import { useState } from 'react'
import { Confirmar } from '../componentes/Modal.jsx'
import { cancelarMiTurno } from '../api.js'
import { fechaRelativa, horaFin } from '../servicios/fechas.js'
import { capitalizar } from '../servicios/whatsapp.js'

export default function MisTurnos({ turnos, hoy, alCambiar }) {
  const [cancelando, setCancelando] = useState(null)
  const proximos = turnos.filter((turno) => turno.estado === 'reservado' && !turno.pasado)
  if (!proximos.length) return null

  return (
    <section className="animate-aparecer tarjeta overflow-hidden" aria-label="Tus turnos">
      <div className="flex items-center gap-2 border-b border-carbon-800 px-4 py-2.5">
        <span className="h-2 w-2 rounded-full bg-rojo" aria-hidden="true" />
        <p className="rotulo">{proximos.length === 1 ? 'Tu próximo turno' : 'Tus próximos turnos'}</p>
      </div>
      <ul className="divide-y divide-carbon-800">
        {proximos.map((turno) => (
          <li key={turno.codigo} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {capitalizar(fechaRelativa(turno.fecha, hoy))} · <span className="cifras">{turno.hora}</span> hs
              </p>
              <p className="truncate text-xs text-carbon-400">
                {turno.servicio} · hasta las {horaFin(turno.hora, turno.duracion)}
              </p>
            </div>
            <button type="button" className="boton boton-peligro boton-chico" onClick={() => setCancelando(turno)}>
              Cancelar
            </button>
          </li>
        ))}
      </ul>

      {cancelando && (
        <Confirmar
          titulo="¿Cancelar el turno?"
          textoBoton="Sí, cancelar"
          peligro
          exito="Turno cancelado"
          alConfirmar={async () => {
            await cancelarMiTurno(cancelando.codigo)
            alCambiar()
          }}
          alCerrar={() => setCancelando(null)}
        >
          {capitalizar(fechaRelativa(cancelando.fecha, hoy))} a las {cancelando.hora} hs ({cancelando.servicio}). El horario
          queda libre para otra persona.
        </Confirmar>
      )}
    </section>
  )
}
