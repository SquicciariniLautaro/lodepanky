// publico/Confirmacion.jsx
// Lo que ve el cliente apenas reserva: el resumen del turno y atajos para
// avisar por WhatsApp y agendarlo en su calendario.

import IconoWhatsApp from '../componentes/IconoWhatsApp.jsx'
import { enlaceTurno } from '../enlaces.js'
import { enlaceCalendario, enlaceMapa } from '../servicios/agenda.js'
import { duracionTexto, fechaLarga, horaFin } from '../servicios/fechas.js'
import { pesos } from '../servicios/formato.js'
import { capitalizar, enlaceWhatsApp, mensajeReserva, primerNombre } from '../servicios/whatsapp.js'

export default function Confirmacion({ turno, negocio, alOtroTurno }) {
  return (
    <div className="animate-aparecer">
      <div className="flex flex-col items-center text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-crema text-carbon-950">
          <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <h2 className="mt-4 text-3xl font-semibold">¡Listo, {primerNombre(turno.cliente)}!</h2>
        <p className="mt-1 text-sm text-carbon-300">Tu turno está confirmado. Te esperamos.</p>
      </div>

      {/* El "ticket" del turno, con la franja del poste arriba. */}
      <div className="tarjeta mt-6 overflow-hidden">
        <div className="poste h-2" aria-hidden="true" />
        <dl className="divide-y divide-carbon-800 px-5 text-sm">
          <Fila nombre="Día" valor={capitalizar(fechaLarga(turno.fecha))} />
          <Fila
            nombre="Hora"
            valor={`${turno.hora} a ${horaFin(turno.hora, turno.duracion)} hs`}
          />
          <Fila nombre="Servicio" valor={`${turno.servicio} · ${duracionTexto(turno.duracion)}`} />
          <Fila nombre="Precio" valor={pesos(turno.precio)} fuerte />
          {negocio.direccion && (
            <Fila
              nombre="Dónde"
              valor={
                <a href={enlaceMapa(negocio.direccion)} target="_blank" rel="noopener noreferrer" className="enlace-raya">
                  {negocio.direccion}
                </a>
              }
            />
          )}
        </dl>
      </div>

      <div className="mt-5 grid gap-2.5">
        <a
          href={enlaceWhatsApp(negocio.whatsapp, mensajeReserva(turno, enlaceTurno(turno.codigo)))}
          target="_blank"
          rel="noopener noreferrer"
          className="boton boton-verde w-full py-3"
        >
          <IconoWhatsApp />
          Recibir mi turno por WhatsApp
        </a>
        <p className="mb-1 text-center text-xs leading-relaxed text-carbon-300">
          Se abre el chat con la barbería y el mensaje ya escrito: tocá enviar y te quedan ahí los datos y el link para verlo o
          cancelarlo.
        </p>
        <div className="grid grid-cols-2 gap-2.5">
          <a
            href={enlaceCalendario(turno, negocio)}
            target="_blank"
            rel="noopener noreferrer"
            className="boton boton-borde"
          >
            Agendar
          </a>
          <button type="button" className="boton boton-borde" onClick={alOtroTurno}>
            Otro turno
          </button>
        </div>
      </div>
      <p className="mt-4 text-center text-xs leading-relaxed text-carbon-400">
        También lo encontrás en “Mis turnos”, en esta misma página.
      </p>
    </div>
  )
}

function Fila({ nombre, valor, fuerte = false }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className="text-carbon-400">{nombre}</dt>
      <dd className={`min-w-0 text-right break-words ${fuerte ? 'cifras text-base font-semibold' : 'font-medium'}`}>{valor}</dd>
    </div>
  )
}
