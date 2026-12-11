// publico/MisTurnos.jsx
// Los turnos de este cliente, sin registrarse: los que saco desde este celular
// y los que abrio con su link personal. Nadie ve los de otro.
//   * TurnosProximos: la tarjeta de la pagina, solo si tiene alguno por venir.
//   * VentanaMisTurnos: la ventana "Mis turnos", con los proximos y los anteriores.
// Los puede cancelar; para moverlos a otro dia u hora le escribe a Panky.

import { useState } from 'react'
import { cancelarMiTurno } from '../api.js'
import IconoWhatsApp from '../componentes/IconoWhatsApp.jsx'
import Modal, { Confirmar } from '../componentes/Modal.jsx'
import { fechaRelativa, horaFin } from '../servicios/fechas.js'
import { capitalizar, enlaceWhatsApp, mensajeCambio } from '../servicios/whatsapp.js'

export const esProximo = (turno) => turno.estado === 'reservado' && !turno.pasado

export function TurnosProximos({ turnos, hoy, negocio, alCambiar }) {
  const proximos = turnos.filter(esProximo)
  if (!proximos.length) return null

  return (
    <section className="animate-aparecer tarjeta overflow-hidden" aria-label="Tus turnos">
      <div className="flex items-center gap-2 border-b border-carbon-800 px-4 py-2.5">
        <span className="h-2 w-2 rounded-full bg-[#2fd27a]" aria-hidden="true" />
        <p className="rotulo">{proximos.length === 1 ? 'Tu turno confirmado' : 'Tus turnos confirmados'}</p>
      </div>
      <ListaProximos turnos={proximos} hoy={hoy} negocio={negocio} alCambiar={alCambiar} className="px-4" />
    </section>
  )
}

export function VentanaMisTurnos({ turnos, error, sinEncontrar, hoy, negocio, alCambiar, alReintentar, alCerrar }) {
  const proximos = (turnos || []).filter(esProximo)
  // Los anteriores, del mas nuevo al mas viejo.
  const anteriores = (turnos || []).filter((turno) => !esProximo(turno)).reverse()

  return (
    <Modal titulo="Mis turnos" alCerrar={alCerrar}>
      {error ? (
        <div className="flex items-center justify-between gap-3 text-sm text-carbon-300">
          <span>{error}</span>
          <button type="button" className="boton boton-borde boton-chico" onClick={alReintentar}>
            Reintentar
          </button>
        </div>
      ) : !turnos ? (
        <p className="py-6 text-center text-sm text-carbon-400">Buscando tus turnos...</p>
      ) : (
        <div className="grid grid-cols-1 gap-5">
          {sinEncontrar && (
            <p role="alert" className="rounded-xl border border-rojo/40 bg-rojo/10 px-3.5 py-2.5 text-sm text-crema">
              {sinEncontrar}
            </p>
          )}

          {proximos.length > 0 && (
            <div>
              <p className="rotulo">Confirmados</p>
              <ListaProximos turnos={proximos} hoy={hoy} negocio={negocio} alCambiar={alCambiar} />
            </div>
          )}

          {anteriores.length > 0 && (
            <div>
              <p className="rotulo">Anteriores</p>
              <ul className="divide-y divide-carbon-800">
                {anteriores.map((turno) => (
                  <li key={turno.codigo} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <span className="min-w-0">
                      <span className="block font-medium text-carbon-300">
                        {capitalizar(fechaRelativa(turno.fecha, hoy))} · <span className="cifras">{turno.hora}</span> hs
                      </span>
                      <span className="block truncate text-xs text-carbon-400">{turno.servicio}</span>
                    </span>
                    <span className="shrink-0 text-xs text-carbon-400">{comoTermino(turno)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!turnos.length && !sinEncontrar && (
            <p className="text-sm leading-relaxed text-carbon-300">Todavía no sacaste ningún turno desde este celular.</p>
          )}

          <div className="rounded-2xl bg-carbon-850 p-4">
            <p className="text-sm leading-relaxed text-carbon-300">
              ¿Falta alguno? Abrí el link que te quedó en el chat de WhatsApp, o pedinos que te lo mandemos de nuevo.
            </p>
            <a
              href={enlaceWhatsApp(negocio.whatsapp, 'Hola! ¿Me pasás el link para ver mi turno?')}
              target="_blank"
              rel="noopener noreferrer"
              className="boton boton-borde boton-chico mt-3"
            >
              <IconoWhatsApp className="h-4 w-4" />
              Pedir mi link
            </a>
          </div>
        </div>
      )}
    </Modal>
  )
}

function comoTermino(turno) {
  if (turno.estado === 'cancelado') return turno.cancelado_por === 'local' ? 'Cancelado por la barbería' : 'Cancelado'
  return turno.estado === 'ausente' ? 'No viniste' : 'Atendido'
}

function ListaProximos({ turnos, hoy, negocio, alCambiar, className = '' }) {
  const [cancelando, setCancelando] = useState(null)

  return (
    <>
      <ul className={`divide-y divide-carbon-800 ${className}`}>
        {turnos.map((turno) => (
          <li key={turno.codigo} className="flex flex-wrap items-center gap-x-3 gap-y-2.5 py-3">
            <div className="min-w-44 flex-1">
              <p className="font-semibold">
                {capitalizar(fechaRelativa(turno.fecha, hoy))} · <span className="cifras">{turno.hora}</span> hs
              </p>
              <p className="truncate text-xs text-carbon-400">
                {turno.servicio} · hasta las {horaFin(turno.hora, turno.duracion)}
              </p>
            </div>
            <div className="flex gap-2">
              <a
                href={enlaceWhatsApp(negocio.whatsapp, mensajeCambio(turno))}
                target="_blank"
                rel="noopener noreferrer"
                className="boton boton-borde boton-chico"
              >
                Pedir un cambio
              </a>
              <button type="button" className="boton boton-peligro boton-chico" onClick={() => setCancelando(turno)}>
                Cancelar
              </button>
            </div>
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
    </>
  )
}
