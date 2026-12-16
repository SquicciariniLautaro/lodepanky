// publico/Confirmacion.jsx
// Lo que ve el cliente apenas reserva: el resumen del turno, el aviso de que
// le llega por mail y un atajo para agendarlo en su calendario.

import { MODO_PRUEBA } from '../api.js'
import { enlaceCalendario, enlaceMapa } from '../servicios/agenda.js'
import { diasEntre, duracionTexto, fechaLarga, horaFin } from '../servicios/fechas.js'
import { pesos } from '../servicios/formato.js'
import { capitalizar, primerNombre } from '../servicios/whatsapp.js'

export default function Confirmacion({ turno, negocio, hoy, alOtroTurno }) {
  // El recordatorio sale a la mañana del dia anterior: para hoy o manana ya no llega.
  const conRecordatorio = diasEntre(hoy, turno.fecha) >= 2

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

      {turno.correo && (
        <div className="mt-5 flex items-start gap-3 rounded-2xl bg-carbon-850 px-4 py-3.5 text-sm">
          <svg viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0 text-crema" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
            <rect x="3" y="5" width="18" height="14" rx="2.5" />
            <path d="M3.5 7l8.5 6 8.5-6" strokeLinejoin="round" />
          </svg>
          <p className="min-w-0 leading-relaxed text-carbon-300">
            {MODO_PRUEBA ? (
              <>En la página real te llegaría un mail a </>
            ) : (
              <>Te mandamos los datos a </>
            )}
            <span className="font-semibold break-words text-crema">{turno.correo}</span>, con el botón para verlo o
            cancelarlo.{conRecordatorio && ' El día anterior te llega un recordatorio.'} Si no lo ves, revisá en spam.
          </p>
        </div>
      )}

      <div className="mt-5 grid gap-2.5">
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
