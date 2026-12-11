// panel/Agenda.jsx
// La agenda del dia: los turnos en orden, los ratos libres para anotar uno
// nuevo y una tira con la semana para moverse rapido.

import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { leerAgenda } from '../apiAdmin.js'
import IconoWhatsApp from '../componentes/IconoWhatsApp.jsx'
import { enlaceTurno } from '../enlaces.js'
import { armarDia, estadoDeTurno, textoFranjas } from '../servicios/agenda.js'
import { diaSemana, duracionTexto, fechaLarga, fechaPartes, horaFin, lunesDe, sumarDias } from '../servicios/fechas.js'
import { pesos } from '../servicios/formato.js'
import { capitalizar, enlaceWhatsApp, mensajeRecordatorio, numeroWhatsApp } from '../servicios/whatsapp.js'
import DetalleTurno from './DetalleTurno.jsx'
import { EtiquetaEstado } from './EtiquetaEstado.jsx'
import FormTurno from './FormTurno.jsx'

// Cada cuanto se vuelve a leer la agenda sola, para ver los turnos que entran
// desde la pagina mientras el panel esta abierto.
const REFRESCO_MS = 60_000

export default function Agenda({ ajustes }) {
  const { hoy, horarios, servicios, configuracion } = ajustes
  const negocio = { nombre: configuracion.negocio_nombre, direccion: configuracion.direccion }

  const [fecha, setFecha] = useState(hoy)
  const lunes = lunesDe(fecha)
  const [semana, setSemana] = useState(null)
  const [error, setError] = useState('')
  const [vuelta, setVuelta] = useState(0)
  const recargar = useCallback(() => setVuelta((n) => n + 1), [])

  const [formulario, setFormulario] = useState(null)
  const [detalleId, setDetalleId] = useState(null)

  useEffect(() => {
    let vigente = true
    leerAgenda(lunes, sumarDias(lunes, 6))
      .then((datos) => {
        if (!vigente) return
        setSemana({ lunes, ...datos })
        setError('')
      })
      .catch((fallo) => vigente && setError(fallo.message))
    return () => {
      vigente = false
    }
  }, [lunes, vuelta])

  // Refresco automatico mientras la pestana esta a la vista.
  useEffect(() => {
    const reloj = setInterval(() => {
      if (document.visibilityState === 'visible') recargar()
    }, REFRESCO_MS)
    return () => clearInterval(reloj)
  }, [recargar])

  const listo = semana && semana.lunes === lunes
  const dia = listo ? armarDia({ fecha, turnos: semana.turnos, horarios, bloqueos: semana.bloqueos, ahora: semana.ahora }) : null
  const detalle = listo && detalleId ? semana.turnos.find((turno) => turno.id === detalleId) : null

  return (
    <div className="grid grid-cols-1 gap-5">
      {/* Navegacion: dia anterior / hoy / siguiente, y saltar a cualquier fecha. */}
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="titulo-seccion mr-auto">Agenda</h1>
        <div className="flex items-center gap-1.5">
          <button type="button" className="boton boton-suave boton-chico h-9 w-9 px-0" aria-label="Día anterior" onClick={() => setFecha(sumarDias(fecha, -1))}>
            <Flecha izquierda />
          </button>
          <button type="button" className="boton boton-suave boton-chico h-9" disabled={fecha === hoy} onClick={() => setFecha(hoy)}>
            Hoy
          </button>
          <button type="button" className="boton boton-suave boton-chico h-9 w-9 px-0" aria-label="Día siguiente" onClick={() => setFecha(sumarDias(fecha, 1))}>
            <Flecha />
          </button>
          <label className="sr-only" htmlFor="ir-a-fecha">
            Ir a una fecha
          </label>
          <input
            id="ir-a-fecha"
            type="date"
            className="campo h-9 w-auto py-1 text-sm"
            value={fecha}
            onChange={(evento) => evento.target.value && setFecha(evento.target.value)}
          />
        </div>
        <button
          type="button"
          className="boton boton-rojo w-full sm:w-auto"
          onClick={() => setFormulario({ inicial: { fecha } })}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <path d="M12 5v14M5 12h14" strokeLinecap="round" />
          </svg>
          Anotar turno
        </button>
      </div>

      {/* La semana: cada dia con cuantos turnos tiene. */}
      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: 7 }, (_, n) => {
          const esteDia = sumarDias(lunes, n)
          const partes = fechaPartes(esteDia)
          const cantidad = listo
            ? semana.turnos.filter((turno) => turno.fecha === esteDia && turno.estado === 'reservado').length
            : 0
          const abierto = horarios.some((franja) => franja.dia === diaSemana(esteDia))
          return (
            <button
              key={esteDia}
              type="button"
              aria-pressed={esteDia === fecha}
              onClick={() => setFecha(esteDia)}
              className={`opcion relative flex flex-col items-center py-2 ${abierto ? '' : 'opacity-60'}`}
            >
              <span className="text-[10px] font-medium uppercase opacity-75">{partes.dia}</span>
              <span className="cifras text-xl leading-tight font-semibold">{partes.numero}</span>
              <span className={`cifras text-[10px] font-semibold ${cantidad ? '' : 'opacity-40'}`}>
                {cantidad ? (
                  <>
                    {cantidad}
                    <span className="max-sm:hidden"> turno{cantidad === 1 ? '' : 's'}</span>
                  </>
                ) : (
                  '—'
                )}
              </span>
              {esteDia === hoy && <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-rojo" aria-label="Hoy" />}
            </button>
          )
        })}
      </div>

      {error && !listo ? (
        <div className="tarjeta flex flex-col items-center gap-3 p-8 text-center text-sm text-carbon-300">
          {error}
          <button type="button" className="boton boton-crema" onClick={recargar}>
            Reintentar
          </button>
        </div>
      ) : !dia ? (
        <div className="grid grid-cols-1 gap-2" aria-busy="true">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-20 animate-pulse rounded-2xl bg-carbon-900" />
          ))}
        </div>
      ) : (
        <section className="animate-aparecer" key={fecha} aria-label={`Turnos del ${fechaLarga(fecha)}`}>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
            <div>
              <h2 className="text-xl font-semibold">
                {fecha === hoy ? 'Hoy, ' : ''}
                {fecha === hoy ? fechaLarga(fecha) : capitalizar(fechaLarga(fecha))}
              </h2>
              <p className="cifras text-xs text-carbon-400">
                {dia.cerrado ? `Cerrado${dia.cerrado.motivo ? ` · ${dia.cerrado.motivo}` : ''}` : textoFranjas(dia.franjas)}
              </p>
            </div>
            {dia.cantidad > 0 && (
              <p className="cifras text-sm text-carbon-300">
                {dia.cantidad} turno{dia.cantidad === 1 ? '' : 's'} · <span className="font-semibold text-crema">{pesos(dia.total)}</span>
              </p>
            )}
          </div>

          {!dia.items.length ? (
            <div className="tarjeta flex flex-col items-center gap-3 px-6 py-10 text-center">
              <p className="text-sm text-carbon-300">
                {dia.abierto ? 'No hay turnos este día.' : 'Este día no se atiende.'}
              </p>
              <button type="button" className="boton boton-borde boton-chico" onClick={() => setFormulario({ inicial: { fecha } })}>
                Anotar un turno igual
              </button>
            </div>
          ) : (
            <ol className="grid grid-cols-1 gap-2">
              {dia.items.map((item) => (
                <li key={item.clave}>
                  {item.tipo === 'turno' ? (
                    <TarjetaTurno
                      turno={item.turno}
                      ahora={semana.ahora}
                      negocio={negocio}
                      alAbrir={() => setDetalleId(item.turno.id)}
                    />
                  ) : item.tipo === 'libre' ? (
                    <button
                      type="button"
                      onClick={() => setFormulario({ inicial: { fecha, hora: item.desde } })}
                      className="group flex w-full items-center gap-3 rounded-2xl border border-dashed border-carbon-700 px-4 py-2.5 text-left text-sm text-carbon-400 transition-colors duration-200 hover:border-carbon-400 hover:text-crema"
                    >
                      <span className="cifras w-12 shrink-0 font-semibold">{item.desde}</span>
                      <span className="min-w-0 flex-1 truncate">
                        Libre hasta las {item.hasta} · {duracionTexto(item.minutos)}
                      </span>
                      <span className="shrink-0 text-xs font-semibold opacity-0 transition-opacity group-hover:opacity-100 max-md:opacity-100">
                        + Anotar
                      </span>
                    </button>
                  ) : (
                    <div className="poste-tenue flex items-center gap-3 rounded-2xl border border-carbon-800 px-4 py-2.5 text-sm text-carbon-400">
                      <span className="cifras w-12 shrink-0 font-semibold">{item.bloqueo.desde}</span>
                      <span className="min-w-0 flex-1 truncate">
                        Bloqueado hasta las {item.bloqueo.hasta}
                        {item.bloqueo.motivo ? ` · ${item.bloqueo.motivo}` : ''}
                      </span>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {detalle && (
        <DetalleTurno
          turno={detalle}
          ahora={semana.ahora}
          negocio={negocio}
          alCambiar={recargar}
          alEditar={() => {
            setFormulario({ turno: detalle })
            setDetalleId(null)
          }}
          alCerrar={() => setDetalleId(null)}
        />
      )}

      {formulario && (
        <FormTurno
          turno={formulario.turno}
          inicial={formulario.inicial}
          servicios={servicios}
          alCerrar={() => setFormulario(null)}
          alGuardar={(guardado, editado) => {
            setFormulario(null)
            toast.success(editado ? 'Turno actualizado' : 'Turno anotado')
            setFecha(guardado.fecha)
            recargar()
            // Recien anotado: se abre para poder mandarle la confirmacion.
            if (!editado && guardado.telefono) setDetalleId(guardado.id)
          }}
        />
      )}
    </div>
  )
}

function TarjetaTurno({ turno, ahora, negocio, alAbrir }) {
  const estado = estadoDeTurno(turno, ahora)
  const apagado = estado === 'cancelado' || estado === 'ausente'
  const numero = numeroWhatsApp(turno.telefono)

  return (
    <div
      className={`group relative flex items-stretch gap-3 rounded-2xl border bg-carbon-900 transition-colors duration-200 ${
        estado === 'en_curso' ? 'border-crema/70' : 'border-carbon-700/80 hover:border-carbon-500'
      } ${apagado ? 'opacity-55' : ''}`}
    >
      {/* Franja de color a la izquierda: el estado de un vistazo (con texto al lado). */}
      <span
        className={`w-1 shrink-0 rounded-l-2xl ${
          estado === 'proximo' ? 'bg-azul' : estado === 'en_curso' ? 'poste' : estado === 'atendido' ? 'bg-[#1f9d55]' : 'bg-carbon-700'
        }`}
        aria-hidden="true"
      />
      <button type="button" onClick={alAbrir} className="flex min-w-0 flex-1 items-start gap-3 py-3 pr-2 text-left">
        <span className="w-12 shrink-0">
          <span className={`cifras block font-semibold ${apagado ? 'line-through' : ''}`}>{turno.hora}</span>
          <span className="cifras block text-[11px] text-carbon-500">{horaFin(turno.hora, turno.duracion)}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block truncate font-semibold ${estado === 'cancelado' ? 'line-through' : ''}`}>{turno.cliente}</span>
          <span className="block truncate text-xs text-carbon-400">
            {turno.servicio} · <span className="cifras">{pesos(turno.precio)}</span>
            {turno.origen === 'web' ? ' · desde la página' : ''}
          </span>
          {turno.nota && <span className="mt-1 block truncate text-xs text-carbon-300 italic">“{turno.nota}”</span>}
        </span>
        <span className="hidden shrink-0 sm:block">
          <EtiquetaEstado estado={estado} />
        </span>
      </button>
      {numero && estado === 'proximo' && (
        <a
          href={enlaceWhatsApp(numero, mensajeRecordatorio(turno, negocio, enlaceTurno(turno.codigo)))}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Mandarle un recordatorio a ${turno.cliente}`}
          title="Recordatorio por WhatsApp"
          className="my-2 mr-2 flex w-10 shrink-0 items-center justify-center rounded-xl text-[#5fd394] transition-colors duration-200 hover:bg-[#1f9d55]/15"
        >
          <IconoWhatsApp className="h-5 w-5" />
        </a>
      )}
      <span className="absolute -top-2 right-3 sm:hidden">
        <EtiquetaEstado estado={estado} />
      </span>
    </div>
  )
}

function Flecha({ izquierda = false }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <path d={izquierda ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
