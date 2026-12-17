// Reservar.jsx
// La pagina publica: el cliente elige servicio, dia y hora, deja su nombre,
// WhatsApp y mail, y el turno queda confirmado en el momento (la confirmacion
// le llega por mail).

import { useCallback, useEffect, useRef, useState } from 'react'
import { Toaster } from 'react-hot-toast'
import { Link } from 'react-router'
import { MODO_PRUEBA, leerDatosPublicos, leerHorariosLibres, reservarTurno } from './api.js'
import Logo from './componentes/Logo.jsx'
import Pie from './componentes/Pie.jsx'
import { NEGOCIO } from './negocio.js'
import Confirmacion from './publico/Confirmacion.jsx'
import Info from './publico/Info.jsx'
import { TurnosProximos, VentanaMisTurnos, esProximo } from './publico/MisTurnos.jsx'
import { ElegirDia, ElegirHora, ElegirServicio, Paso } from './publico/Pasos.jsx'
import { datosGuardados, recordarDatos, recordarTurno } from './publico/memoria.js'
import { useMisTurnos } from './publico/useMisTurnos.js'
import { diasReservables, textoFranjas } from './servicios/agenda.js'
import { diaSemana, fechaRelativa } from './servicios/fechas.js'
import { correoValido, pesos } from './servicios/formato.js'
import { capitalizar, numeroWhatsApp } from './servicios/whatsapp.js'
import Tijera from './tijera/Tijera.jsx'

const ESTILO_AVISOS = {
  style: { background: '#202024', color: '#f4f0e8', border: '1px solid #3b3b42', fontSize: '14px' },
}

export default function Reservar() {
  const [datos, setDatos] = useState(null)
  const [errorCarga, setErrorCarga] = useState('')

  const cargar = useCallback(async () => {
    setErrorCarga('')
    try {
      setDatos(await leerDatosPublicos())
    } catch (error) {
      setErrorCarga(error.message)
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  return (
    <div className="flex min-h-screen flex-col">
      <Toaster position="top-center" toastOptions={ESTILO_AVISOS} />
      <div className="poste poste-animado h-1.5" aria-hidden="true" />
      {MODO_PRUEBA && (
        // Solo en el boceto: aclara que los datos son de prueba y lleva al panel.
        <p className="border-b border-carbon-800 bg-carbon-900 px-4 py-2 text-center text-xs text-carbon-300">
          Boceto de prueba: los turnos son inventados y se borran al recargar la página.{' '}
          <Link to="/admin" className="font-semibold whitespace-nowrap text-crema underline underline-offset-2">
            Ver el panel de Panky →
          </Link>
        </p>
      )}

      {errorCarga ? (
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
          <Logo />
          <p className="text-sm text-carbon-300">{errorCarga}</p>
          <button type="button" className="boton boton-crema" onClick={cargar}>
            Reintentar
          </button>
        </main>
      ) : !datos ? (
        <main className="flex flex-1 items-center justify-center py-16" aria-busy="true">
          <Logo className="h-24 w-24 animate-pulse" />
        </main>
      ) : (
        <Pagina datos={datos} />
      )}

      <Pie negocio={datos?.negocio} />
    </div>
  )
}

function Pagina({ datos }) {
  const { negocio, horarios, hoy } = datos
  const franjasHoy = horarios.filter((franja) => franja.dia === diaSemana(hoy))
  const cerradoHoy = datos.cerrados.includes(hoy)

  const mios = useMisTurnos()
  const porVenir = (mios.turnos || []).filter(esProximo).length

  const [confirmado, setConfirmado] = useState(null)
  const reserva = useRef(null)

  // Al cancelar, el horario vuelve a estar libre: se releen los turnos y las horas.
  const [cancelados, setCancelados] = useState(0)
  function alCancelar() {
    mios.leer()
    setCancelados((n) => n + 1)
  }

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-8 pb-14 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-14 lg:pt-16">
      <aside className="relative lg:sticky lg:top-10 lg:self-start">
        {/* En el celular va a la derecha del texto; en la PC, al lado del logo. */}
        <Tijera className="absolute top-[4.8rem] -right-1 h-36 w-36 lg:-top-12 lg:right-0 lg:h-56 lg:w-56" />
        <div className="flex items-center gap-3 lg:block">
          {/* El logo y, a su lado, el poste de barberia girando. */}
          <div className="flex shrink-0 items-center gap-1 lg:gap-3">
            <Logo className="h-20 w-20 lg:h-28 lg:w-28" />
            <Tijera modelo="poste" className="h-24 w-8 lg:h-40 lg:w-14" />
          </div>
          <div className="min-w-0 lg:mt-6">
            <p className="rotulo">
              {NEGOCIO.bajada} · {NEGOCIO.ciudad}
            </p>
            <h1 className="mt-1 text-[2rem] leading-none font-bold tracking-tight sm:text-4xl lg:text-6xl">
              {negocio.nombre}
            </h1>
          </div>
        </div>

        <p className="mt-5 max-w-md pr-36 text-[15px] leading-relaxed text-carbon-300 lg:pr-0">
          Reservá tu turno en un minuto: elegí el servicio, el día y la hora que te quede cómoda.
        </p>

        <p className="mt-4 flex items-center gap-2 text-sm">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${franjasHoy.length && !cerradoHoy ? 'bg-[#2fd27a]' : 'bg-carbon-500'}`}
            aria-hidden="true"
          />
          {franjasHoy.length && !cerradoHoy ? (
            <span>
              Hoy atendemos de <span className="cifras">{textoFranjas(franjasHoy)}</span>
            </span>
          ) : (
            <span className="text-carbon-300">Hoy está cerrado</span>
          )}
        </p>

        <button type="button" className="boton boton-borde mt-5 w-full sm:w-auto" onClick={mios.abrir}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
            <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
            <path d="M3.5 10h17M8 3v4M16 3v4" strokeLinecap="round" />
          </svg>
          Mis turnos
          {porVenir > 0 && (
            <span className="cifras rounded-full bg-crema px-1.5 text-xs leading-5 text-carbon-950">{porVenir}</span>
          )}
        </button>

        {negocio.aviso && (
          <p className="mt-5 rounded-2xl border border-rojo/40 bg-rojo/10 px-4 py-3 text-sm leading-relaxed text-crema">
            {negocio.aviso}
          </p>
        )}

        <div className="mt-8 hidden lg:block">
          <Info negocio={negocio} horarios={horarios} hoy={hoy} />
        </div>
      </aside>

      <div className="mt-8 grid min-w-0 grid-cols-1 content-start gap-4 lg:mt-0">
        {!confirmado && <TurnosProximos turnos={mios.turnos || []} hoy={hoy} negocio={negocio} alCambiar={alCancelar} />}

        <div ref={reserva} className="tarjeta scroll-mt-4 p-5 sm:p-7">
          {confirmado ? (
            <Confirmacion
              turno={confirmado}
              negocio={negocio}
              hoy={hoy}
              alOtroTurno={() => {
                setConfirmado(null)
                mios.leer()
              }}
            />
          ) : (
            <Formulario
              datos={datos}
              cancelados={cancelados}
              alReservar={(turno) => {
                setConfirmado(turno)
                reserva.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }}
            />
          )}
        </div>

        <div className="mt-4 lg:hidden">
          <Info negocio={negocio} horarios={horarios} hoy={hoy} />
        </div>
      </div>

      {mios.abierta && (
        <VentanaMisTurnos
          turnos={mios.turnos}
          error={mios.error}
          sinEncontrar={mios.sinEncontrar}
          hoy={hoy}
          negocio={negocio}
          alCambiar={alCancelar}
          alReintentar={() => mios.leer()}
          alCerrar={mios.cerrar}
        />
      )}
    </main>
  )
}

// Lleva la pantalla hasta un paso si quedo fuera de la vista (en el celular).
function mostrar(elemento) {
  if (!elemento) return
  const { top } = elemento.getBoundingClientRect()
  if (top > window.innerHeight * 0.55 || top < 0) elemento.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function Formulario({ datos, cancelados, alReservar }) {
  const { servicios, horarios, hoy, cerrados, negocio } = datos
  const dias = diasReservables({ hoy, diasAdelante: negocio.dias_adelante, horarios, cerrados })

  const [servicioId, setServicioId] = useState(servicios.length === 1 ? servicios[0].id : null)
  const [fecha, setFecha] = useState(null)
  const [hora, setHora] = useState(null)
  const [nombre, setNombre] = useState(() => datosGuardados().nombre)
  const [telefono, setTelefono] = useState(() => datosGuardados().telefono)
  const [correo, setCorreo] = useState(() => datosGuardados().correo)
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const enCurso = useRef(false)

  const [horas, setHoras] = useState([])
  const [cargandoHoras, setCargandoHoras] = useState(false)
  const [errorHoras, setErrorHoras] = useState('')
  const [vuelta, setVuelta] = useState(0)

  const pasoDia = useRef(null)
  const pasoHora = useRef(null)
  const pasoDatos = useRef(null)

  const servicio = servicios.find((item) => item.id === servicioId) || null

  // Cada vez que cambia el servicio o el dia, se piden los horarios libres.
  useEffect(() => {
    if (!servicioId || !fecha) return undefined
    let vigente = true
    setCargandoHoras(true)
    setErrorHoras('')
    leerHorariosLibres(servicioId, fecha)
      .then((libres) => {
        if (!vigente) return
        setHoras(libres)
        // Si la hora elegida ya no esta libre (otro servicio dura mas), se suelta.
        setHora((actual) => (actual && libres.includes(actual) ? actual : null))
      })
      .catch((fallo) => vigente && setErrorHoras(fallo.message))
      .finally(() => vigente && setCargandoHoras(false))
    return () => {
      vigente = false
    }
  }, [servicioId, fecha, vuelta, cancelados])

  function elegirServicio(id) {
    setServicioId(id)
    setError('')
    if (!fecha) {
      const primero = dias.find((dia) => dia.abierto)
      if (primero) setFecha(primero.fecha)
    }
    requestAnimationFrame(() => mostrar(pasoDia.current))
  }

  function elegirDia(nueva) {
    setFecha(nueva)
    setHora(null)
    setError('')
    requestAnimationFrame(() => mostrar(pasoHora.current))
  }

  function elegirHora(nueva) {
    setHora(nueva)
    setError('')
    requestAnimationFrame(() => mostrar(pasoDatos.current))
  }

  async function confirmar(evento) {
    evento.preventDefault()
    if (enCurso.current) return
    const numero = numeroWhatsApp(telefono)
    if (nombre.trim().length < 2) return setError('Escribí tu nombre.')
    if (!numero) return setError('Revisá tu WhatsApp: escribilo con el código de área, por ejemplo 388 512 3456.')
    if (!correoValido(correo)) return setError('Revisá tu mail: ahí te llega la confirmación del turno.')

    enCurso.current = true
    setEnviando(true)
    setError('')
    try {
      const turno = await reservarTurno({
        servicio: servicioId,
        fecha,
        hora,
        nombre: nombre.trim(),
        telefono: numero,
        correo: correo.trim(),
      })
      recordarTurno(turno.codigo)
      recordarDatos(nombre.trim(), telefono.trim(), correo.trim())
      alReservar(turno)
    } catch (fallo) {
      setError(fallo.message)
      // Si el horario se ocupo mientras completaba, se actualiza la lista.
      if (/ocupar/i.test(fallo.message)) {
        setHora(null)
        setVuelta((n) => n + 1)
      }
    } finally {
      enCurso.current = false
      setEnviando(false)
    }
  }

  const listo = servicio && fecha && hora

  return (
    <form onSubmit={confirmar} className="grid grid-cols-1 gap-8">
      <Paso numero={1} titulo="Servicios">
        <ElegirServicio servicios={servicios} elegido={servicioId} alElegir={elegirServicio} />
      </Paso>

      <Paso
        ref={pasoDia}
        numero={2}
        titulo="¿Qué día?"
        activo={Boolean(servicio)}
        detalle={fecha ? capitalizar(fechaRelativa(fecha, hoy)) : ''}
      >
        <ElegirDia dias={dias} hoy={hoy} elegido={fecha} alElegir={elegirDia} />
      </Paso>

      <Paso ref={pasoHora} numero={3} titulo="¿A qué hora?" activo={Boolean(servicio && fecha)}>
        {servicio && fecha ? (
          <ElegirHora
            horas={horas}
            cargando={cargandoHoras}
            error={errorHoras}
            elegida={hora}
            alElegir={elegirHora}
            alReintentar={() => setVuelta((n) => n + 1)}
          />
        ) : (
          <p className="text-sm text-carbon-400">Primero elegí el servicio y el día.</p>
        )}
      </Paso>

      <Paso ref={pasoDatos} numero={4} titulo="Tus datos" activo={Boolean(listo)}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="etiqueta">
            Nombre y apellido
            <input
              className="campo mt-1.5"
              autoComplete="name"
              maxLength={80}
              value={nombre}
              onChange={(evento) => setNombre(evento.target.value)}
              placeholder="Ej: Lucas Pérez"
            />
          </label>
          <label className="etiqueta">
            WhatsApp
            <input
              className="campo mt-1.5"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={24}
              value={telefono}
              onChange={(evento) => setTelefono(evento.target.value)}
              placeholder="Ej: 388 512 3456"
            />
          </label>
          <label className="etiqueta sm:col-span-2">
            Mail <span className="text-carbon-500">(te llega la confirmación)</span>
            <input
              className="campo mt-1.5"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={120}
              value={correo}
              onChange={(evento) => setCorreo(evento.target.value)}
              placeholder="Ej: lucas@gmail.com"
            />
          </label>
        </div>

        {listo && (
          <div className="animate-aparecer mt-5 flex items-center justify-between gap-4 rounded-2xl bg-carbon-850 px-4 py-3.5">
            <div className="min-w-0 text-sm">
              <p className="truncate font-semibold">{servicio.nombre}</p>
              <p className="truncate text-carbon-300">
                {capitalizar(fechaRelativa(fecha, hoy))} · <span className="cifras">{hora}</span> hs
              </p>
            </div>
            <p className="cifras shrink-0 text-2xl font-semibold">{pesos(servicio.precio)}</p>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-4 rounded-xl border border-rojo/40 bg-rojo/10 px-3.5 py-2.5 text-sm text-crema">
            {error}
          </p>
        )}

        <button type="submit" disabled={!listo || enviando} className="boton boton-rojo mt-5 w-full py-3.5 text-base">
          {enviando ? 'Confirmando...' : 'Confirmar turno'}
        </button>
        <p className="mt-3 text-center text-xs text-carbon-400">
          Se paga en el local. Tu WhatsApp y tu mail son solo para avisarte del turno.
        </p>
      </Paso>
    </form>
  )
}
