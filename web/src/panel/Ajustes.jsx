// panel/Ajustes.jsx
// Lo que Panky configura: servicios (precio y cuanto tarda cada uno), horarios
// de atencion, dias cerrados, y los datos y reglas de la pagina de turnos.

import { useState } from 'react'
import {
  eliminarBloqueo, eliminarServicio, guardarBloqueo, guardarConfiguracion, guardarHorarios, guardarServicio,
} from '../apiAdmin.js'
import Modal, { Confirmar } from '../componentes/Modal.jsx'
import { duracionTexto, fechaLarga, NOMBRES_DIAS } from '../servicios/fechas.js'
import { correoValido, leerPesos, miles, pesos } from '../servicios/formato.js'
import { capitalizar, numeroLegible, numeroWhatsApp } from '../servicios/whatsapp.js'
import { useAccion } from './useAccion.js'

export default function Ajustes({ ajustes, alCambiar }) {
  return (
    <div className="grid grid-cols-1 gap-5">
      <h1 className="titulo-seccion">Ajustes</h1>
      <Servicios servicios={ajustes.servicios} alCambiar={alCambiar} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Horarios horarios={ajustes.horarios} alCambiar={alCambiar} />
        <div className="grid grid-cols-1 content-start gap-5">
          <DiasCerrados bloqueos={ajustes.bloqueos} hoy={ajustes.hoy} alCambiar={alCambiar} />
          <Datos configuracion={ajustes.configuracion} alCambiar={alCambiar} />
        </div>
      </div>
    </div>
  )
}

function Encabezado({ titulo, detalle, children }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-carbon-800 px-5 py-4">
      <div className="mr-auto min-w-0">
        <h2 className="font-semibold">{titulo}</h2>
        {detalle && <p className="text-xs text-carbon-400">{detalle}</p>}
      </div>
      {children}
    </div>
  )
}

// --- Servicios -------------------------------------------------------------

function Servicios({ servicios, alCambiar }) {
  const [editando, setEditando] = useState(null)
  const [borrando, setBorrando] = useState(null)

  return (
    <section className="tarjeta overflow-hidden">
      <Encabezado titulo="Servicios y precios" detalle="Lo que dura cada uno arma los horarios de la agenda.">
        <button type="button" className="boton boton-crema boton-chico" onClick={() => setEditando({})}>
          + Servicio
        </button>
      </Encabezado>
      <ul className="divide-y divide-carbon-800">
        {servicios.map((servicio) => (
          <li key={servicio.id} className={`flex items-center gap-3 px-5 py-3.5 ${servicio.activo ? '' : 'opacity-55'}`}>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">
                {servicio.nombre}
                {!servicio.activo && <span className="ml-2 text-xs font-normal text-carbon-400">(oculto)</span>}
              </p>
              <p className="cifras text-xs text-carbon-400">
                {pesos(servicio.precio)} · {duracionTexto(servicio.duracion)}
              </p>
            </div>
            <button type="button" className="boton boton-suave boton-chico" onClick={() => setEditando(servicio)}>
              Editar
            </button>
            <button type="button" className="boton boton-peligro boton-chico" onClick={() => setBorrando(servicio)}>
              Borrar
            </button>
          </li>
        ))}
        {!servicios.length && <li className="px-5 py-6 text-sm text-carbon-400">No hay servicios. Agregá uno.</li>}
      </ul>

      {editando && (
        <FormServicio
          servicio={editando.id ? editando : null}
          alCerrar={() => setEditando(null)}
          alGuardar={() => {
            setEditando(null)
            alCambiar()
          }}
        />
      )}
      {borrando && (
        <Confirmar
          titulo={`¿Borrar “${borrando.nombre}”?`}
          textoBoton="Borrar"
          peligro
          exito="Servicio borrado"
          alConfirmar={async () => {
            await eliminarServicio(borrando.id)
            alCambiar()
          }}
          alCerrar={() => setBorrando(null)}
        >
          Deja de aparecer en la página. Los turnos que ya se hicieron con este servicio quedan como estaban en la agenda y
          en las finanzas. Si solo querés dejar de ofrecerlo por un tiempo, editalo y ocultalo.
        </Confirmar>
      )}
    </section>
  )
}

function FormServicio({ servicio, alGuardar, alCerrar }) {
  const [datos, setDatos] = useState(() => ({
    nombre: servicio?.nombre ?? '',
    descripcion: servicio?.descripcion ?? '',
    precio: servicio ? miles(servicio.precio) : '',
    duracion: String(servicio?.duracion ?? 40),
    activo: servicio?.activo ?? true,
  }))
  const cambiar = (campo, valor) => setDatos((actual) => ({ ...actual, [campo]: valor }))
  const [ocupado, ejecutar] = useAccion()

  function guardar(evento) {
    evento.preventDefault()
    ejecutar(
      async () => {
        const precio = leerPesos(datos.precio)
        if (precio === null || precio < 0) throw new Error('Revisá el precio.')
        await guardarServicio(servicio?.id ?? null, { ...datos, precio, duracion: Number(datos.duracion) })
      },
      { exito: servicio ? 'Servicio actualizado' : 'Servicio agregado', alTerminar: alGuardar },
    )
  }

  return (
    <Modal titulo={servicio ? 'Editar servicio' : 'Nuevo servicio'} alCerrar={alCerrar}>
      <form onSubmit={guardar} className="grid grid-cols-1 gap-4">
        <label className="etiqueta">
          Nombre
          <input
            className="campo mt-1.5"
            required
            maxLength={60}
            value={datos.nombre}
            onChange={(evento) => cambiar('nombre', evento.target.value)}
            placeholder="Ej: Corte y barba"
          />
        </label>
        <label className="etiqueta">
          Descripción <span className="text-carbon-500">(se ve en la página)</span>
          <input
            className="campo mt-1.5"
            maxLength={160}
            value={datos.descripcion}
            onChange={(evento) => cambiar('descripcion', evento.target.value)}
            placeholder="Ej: Corte completo más perfilado de barba"
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="etiqueta">
            Precio
            <span className="relative mt-1.5 block">
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-carbon-400">$</span>
              <input
                className="campo cifras pl-7"
                inputMode="numeric"
                required
                value={datos.precio}
                onChange={(evento) => cambiar('precio', evento.target.value)}
              />
            </span>
          </label>
          <label className="etiqueta">
            Cuánto tarda (min)
            <input
              className="campo cifras mt-1.5"
              type="number"
              inputMode="numeric"
              min="5"
              max="480"
              step="5"
              required
              value={datos.duracion}
              onChange={(evento) => cambiar('duracion', evento.target.value)}
            />
          </label>
        </div>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-carbon-850 px-3.5 py-3 text-sm">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[#d4202f]"
            checked={datos.activo}
            onChange={(evento) => cambiar('activo', evento.target.checked)}
          />
          Se puede reservar desde la página
        </label>
        <p className="text-xs text-carbon-400">
          Cambiar el precio o la duración no toca los turnos que ya están reservados: rige para los nuevos.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="boton boton-borde" onClick={alCerrar} disabled={ocupado}>
            Cancelar
          </button>
          <button type="submit" className="boton boton-crema" disabled={ocupado}>
            {ocupado ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

// --- Horarios --------------------------------------------------------------

// De lunes a domingo, como se lee una semana en Argentina.
const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0]

function Horarios({ horarios, alCambiar }) {
  const [franjas, setFranjas] = useState(() => horarios.map((franja, indice) => ({ ...franja, clave: indice })))
  const [ocupado, ejecutar] = useAccion()
  const cambiado = JSON.stringify(franjas.map(({ dia, desde, hasta }) => ({ dia, desde, hasta }))) !== JSON.stringify(horarios)

  function agregar(dia) {
    const delDia = franjas.filter((franja) => franja.dia === dia)
    const nueva = delDia.length ? { desde: '17:00', hasta: '21:00' } : { desde: '10:00', hasta: '13:30' }
    setFranjas([...franjas, { dia, ...nueva, clave: Date.now() }])
  }

  function cambiar(clave, campo, valor) {
    setFranjas(franjas.map((franja) => (franja.clave === clave ? { ...franja, [campo]: valor } : franja)))
  }

  function copiarATodos(dia) {
    // Copia el horario de este dia a todos los otros dias que estan abiertos
    // (los cerrados siguen cerrados).
    const modelo = franjas.filter((franja) => franja.dia === dia)
    const abiertos = [...new Set(franjas.map((franja) => franja.dia))].filter((otro) => otro !== dia)
    const copias = abiertos.flatMap((otro) =>
      modelo.map((franja, indice) => ({ ...franja, dia: otro, clave: `${otro}-${indice}-${Date.now()}` })),
    )
    setFranjas([...modelo, ...copias])
  }

  function guardar() {
    ejecutar(
      () =>
        guardarHorarios(
          [...franjas]
            .sort((a, b) => a.dia - b.dia || a.desde.localeCompare(b.desde))
            .map(({ dia, desde, hasta }) => ({ dia, desde, hasta })),
        ),
      { exito: 'Horarios guardados', alTerminar: alCambiar },
    )
  }

  return (
    <section className="tarjeta overflow-hidden">
      <Encabezado titulo="Horarios de atención" detalle="Un día sin horarios queda cerrado." />
      <ul className="divide-y divide-carbon-800">
        {ORDEN_DIAS.map((dia) => {
          const delDia = franjas
            .filter((franja) => franja.dia === dia)
            .sort((a, b) => a.desde.localeCompare(b.desde))
          return (
            <li key={dia} className="flex flex-wrap items-start gap-x-3 gap-y-2 px-5 py-3">
              <p className="w-full shrink-0 text-sm font-semibold capitalize sm:w-24 sm:pt-2">{NOMBRES_DIAS[dia]}</p>
              <div className="grid min-w-0 flex-1 gap-2">
                {!delDia.length && <p className="text-sm text-carbon-500 sm:pt-2">Cerrado</p>}
                {delDia.map((franja) => (
                  <div key={franja.clave} className="flex items-center gap-2">
                    <input
                      type="time"
                      step="300"
                      aria-label={`${NOMBRES_DIAS[dia]}: abre`}
                      className="campo cifras w-0 min-w-0 flex-1 px-2.5 py-1.5"
                      value={franja.desde}
                      onChange={(evento) => cambiar(franja.clave, 'desde', evento.target.value)}
                    />
                    <span className="text-xs text-carbon-500">a</span>
                    <input
                      type="time"
                      step="300"
                      aria-label={`${NOMBRES_DIAS[dia]}: cierra`}
                      className="campo cifras w-0 min-w-0 flex-1 px-2.5 py-1.5"
                      value={franja.hasta}
                      onChange={(evento) => cambiar(franja.clave, 'hasta', evento.target.value)}
                    />
                    <button
                      type="button"
                      aria-label="Quitar este horario"
                      className="shrink-0 rounded-lg p-1.5 text-carbon-500 transition-colors hover:bg-carbon-800 hover:text-rojo-claro"
                      onClick={() => setFranjas(franjas.filter((otra) => otra.clave !== franja.clave))}
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path d="M6 6l12 12M18 6L6 18" />
                      </svg>
                    </button>
                  </div>
                ))}
                <div className="flex gap-3">
                  {delDia.length < 3 && (
                    <button type="button" className="text-left text-xs font-semibold text-carbon-400 hover:text-crema" onClick={() => agregar(dia)}>
                      + {delDia.length ? 'Otro horario' : 'Abrir este día'}
                    </button>
                  )}
                  {delDia.length > 0 && (
                    <button type="button" className="text-left text-xs text-carbon-500 hover:text-crema" onClick={() => copiarATodos(dia)}>
                      Copiar a los días abiertos
                    </button>
                  )}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
      <div className="flex items-center justify-end gap-2 border-t border-carbon-800 px-5 py-3">
        {cambiado && (
          <button
            type="button"
            className="boton boton-borde boton-chico"
            disabled={ocupado}
            onClick={() => setFranjas(horarios.map((franja, indice) => ({ ...franja, clave: indice })))}
          >
            Deshacer
          </button>
        )}
        <button type="button" className="boton boton-crema boton-chico" disabled={!cambiado || ocupado} onClick={guardar}>
          {ocupado ? 'Guardando...' : 'Guardar horarios'}
        </button>
      </div>
    </section>
  )
}

// --- Dias cerrados ---------------------------------------------------------

function DiasCerrados({ bloqueos, hoy, alCambiar }) {
  const [agregando, setAgregando] = useState(false)
  const [borrando, setBorrando] = useState(null)

  return (
    <section className="tarjeta overflow-hidden">
      <Encabezado titulo="Días cerrados y ratos bloqueados" detalle="Vacaciones, feriados, un trámite.">
        <button type="button" className="boton boton-crema boton-chico" onClick={() => setAgregando(true)}>
          + Bloquear
        </button>
      </Encabezado>
      {!bloqueos.length ? (
        <p className="px-5 py-5 text-sm text-carbon-400">No hay días cerrados próximamente.</p>
      ) : (
        <ul className="divide-y divide-carbon-800">
          {bloqueos.map((bloqueo) => (
            <li key={bloqueo.id} className="flex items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{capitalizar(fechaLarga(bloqueo.fecha))}</p>
                <p className="truncate text-xs text-carbon-400">
                  {bloqueo.desde ? `De ${bloqueo.desde} a ${bloqueo.hasta}` : 'Todo el día'}
                  {bloqueo.motivo ? ` · ${bloqueo.motivo}` : ''}
                </p>
              </div>
              <button type="button" className="boton boton-peligro boton-chico" onClick={() => setBorrando(bloqueo)}>
                Quitar
              </button>
            </li>
          ))}
        </ul>
      )}

      {agregando && (
        <FormBloqueo
          hoy={hoy}
          alCerrar={() => setAgregando(false)}
          alGuardar={() => {
            setAgregando(false)
            alCambiar()
          }}
        />
      )}
      {borrando && (
        <Confirmar
          titulo="¿Volver a abrir?"
          textoBoton="Sí, abrir"
          exito="Listo, se puede reservar de nuevo"
          alConfirmar={async () => {
            await eliminarBloqueo(borrando.id)
            alCambiar()
          }}
          alCerrar={() => setBorrando(null)}
        >
          {capitalizar(fechaLarga(borrando.fecha))} vuelve a aparecer en la página con sus horarios normales.
        </Confirmar>
      )}
    </section>
  )
}

function FormBloqueo({ hoy, alGuardar, alCerrar }) {
  const [datos, setDatos] = useState({ fecha: hoy, todoElDia: true, desde: '10:00', hasta: '13:30', motivo: '' })
  const cambiar = (campo, valor) => setDatos((actual) => ({ ...actual, [campo]: valor }))
  const [ocupado, ejecutar] = useAccion()

  function guardar(evento) {
    evento.preventDefault()
    ejecutar(
      () =>
        guardarBloqueo({
          fecha: datos.fecha,
          desde: datos.todoElDia ? null : datos.desde,
          hasta: datos.todoElDia ? null : datos.hasta,
          motivo: datos.motivo,
        }),
      { exito: 'Bloqueado', alTerminar: alGuardar },
    )
  }

  return (
    <Modal titulo="Bloquear la agenda" alCerrar={alCerrar}>
      <form onSubmit={guardar} className="grid grid-cols-1 gap-4">
        <label className="etiqueta">
          Día
          <input className="campo mt-1.5" type="date" min={hoy} required value={datos.fecha} onChange={(evento) => cambiar('fecha', evento.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Qué se bloquea">
          <button type="button" role="radio" aria-checked={datos.todoElDia} className="opcion py-2 text-sm font-semibold" onClick={() => cambiar('todoElDia', true)}>
            Todo el día
          </button>
          <button type="button" role="radio" aria-checked={!datos.todoElDia} className="opcion py-2 text-sm font-semibold" onClick={() => cambiar('todoElDia', false)}>
            Un rato
          </button>
        </div>
        {!datos.todoElDia && (
          <div className="grid grid-cols-2 gap-3">
            <label className="etiqueta">
              Desde
              <input className="campo cifras mt-1.5" type="time" step="300" required value={datos.desde} onChange={(evento) => cambiar('desde', evento.target.value)} />
            </label>
            <label className="etiqueta">
              Hasta
              <input className="campo cifras mt-1.5" type="time" step="300" required value={datos.hasta} onChange={(evento) => cambiar('hasta', evento.target.value)} />
            </label>
          </div>
        )}
        <label className="etiqueta">
          Motivo <span className="text-carbon-500">(opcional, solo lo ves vos)</span>
          <input className="campo mt-1.5" maxLength={120} value={datos.motivo} onChange={(evento) => cambiar('motivo', evento.target.value)} placeholder="Ej: Vacaciones" />
        </label>
        <p className="text-xs text-carbon-400">Los turnos que ya estaban reservados ese día no se borran: revisalos en la agenda y avisales.</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="boton boton-borde" onClick={alCerrar} disabled={ocupado}>
            Cancelar
          </button>
          <button type="submit" className="boton boton-crema" disabled={ocupado}>
            {ocupado ? 'Guardando...' : 'Bloquear'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

// --- Datos y reglas --------------------------------------------------------

function Datos({ configuracion, alCambiar }) {
  const [datos, setDatos] = useState(() => ({
    ...configuracion,
    whatsapp: numeroLegible(configuracion.whatsapp),
    correo_avisos: configuracion.correo_avisos || '',
    intervalo_minutos: String(configuracion.intervalo_minutos),
    anticipacion_minutos: String(configuracion.anticipacion_minutos),
    dias_adelante: String(configuracion.dias_adelante),
  }))
  const cambiar = (campo, valor) => setDatos((actual) => ({ ...actual, [campo]: valor }))
  const [ocupado, ejecutar] = useAccion()

  function guardar(evento) {
    evento.preventDefault()
    ejecutar(
      async () => {
        const whatsapp = numeroWhatsApp(datos.whatsapp)
        if (!whatsapp) throw new Error('Revisá el WhatsApp: con código de área, ej. 388 519 7493.')
        const correo_avisos = datos.correo_avisos.trim()
        if (correo_avisos && !correoValido(correo_avisos)) throw new Error('Revisá el mail para los avisos.')
        await guardarConfiguracion({ ...datos, whatsapp, correo_avisos })
      },
      { exito: 'Datos guardados', alTerminar: alCambiar },
    )
  }

  return (
    <section className="tarjeta overflow-hidden">
      <Encabezado titulo="Datos y reglas de la agenda" />
      <form onSubmit={guardar} className="grid grid-cols-1 gap-4 p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="etiqueta">
            WhatsApp del local
            <input className="campo mt-1.5" type="tel" inputMode="tel" value={datos.whatsapp} onChange={(evento) => cambiar('whatsapp', evento.target.value)} />
          </label>
          <label className="etiqueta">
            Dirección
            <input className="campo mt-1.5" maxLength={120} value={datos.direccion} onChange={(evento) => cambiar('direccion', evento.target.value)} />
          </label>
        </div>
        <label className="etiqueta">
          Tu mail para los avisos <span className="text-carbon-500">(vacío = no te llegan)</span>
          <input
            className="campo mt-1.5"
            type="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={120}
            value={datos.correo_avisos}
            onChange={(evento) => cambiar('correo_avisos', evento.target.value)}
            placeholder="Ej: lodepanky@gmail.com"
          />
          <span className="mt-1 block text-[11px] leading-relaxed text-carbon-500">
            Te llega un mail cada vez que alguien saca o cancela un turno desde la página.
          </span>
        </label>
        <label className="etiqueta">
          Aviso en la página <span className="text-carbon-500">(vacío = sin aviso)</span>
          <textarea
            className="campo mt-1.5 min-h-16 resize-y"
            maxLength={300}
            value={datos.aviso}
            onChange={(evento) => cambiar('aviso', evento.target.value)}
            placeholder="Ej: El 24 y el 31 atendemos solo a la mañana."
          />
        </label>
        <div className="grid grid-cols-3 gap-3">
          <label className="etiqueta">
            Turnos cada (min)
            <input className="campo cifras mt-1.5" type="number" min="5" max="240" step="5" required value={datos.intervalo_minutos} onChange={(evento) => cambiar('intervalo_minutos', evento.target.value)} />
          </label>
          <label className="etiqueta">
            Anticipación (min)
            <input className="campo cifras mt-1.5" type="number" min="0" max="2880" step="5" required value={datos.anticipacion_minutos} onChange={(evento) => cambiar('anticipacion_minutos', evento.target.value)} />
          </label>
          <label className="etiqueta">
            Días para adelante
            <input className="campo cifras mt-1.5" type="number" min="1" max="90" required value={datos.dias_adelante} onChange={(evento) => cambiar('dias_adelante', evento.target.value)} />
          </label>
        </div>
        <p className="text-xs leading-relaxed text-carbon-400">
          “Turnos cada” es cada cuántos minutos se ofrece un horario desde que abrís. Además, apenas termina un turno se
          ofrece el horario siguiente, así no quedan huecos. “Anticipación” es cuánto antes hay que reservar como mínimo.
        </p>
        <div className="flex justify-end">
          <button type="submit" className="boton boton-crema boton-chico" disabled={ocupado}>
            {ocupado ? 'Guardando...' : 'Guardar datos'}
          </button>
        </div>
      </form>
    </section>
  )
}
