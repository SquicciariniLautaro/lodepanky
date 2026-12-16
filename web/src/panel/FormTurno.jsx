// panel/FormTurno.jsx
// Anotar un turno nuevo (por ejemplo, alguien que escribio por WhatsApp) o
// editar uno que ya existe: cliente, servicio, dia, hora, lo que dura y el precio.
// Si tiene mail, al cliente le llegan los avisos (lo decide la base).

import { useEffect, useMemo, useRef, useState } from 'react'
import { guardarTurno, leerHorasLibres } from '../apiAdmin.js'
import Modal from '../componentes/Modal.jsx'
import { agruparHoras } from '../servicios/agenda.js'
import { horaFin } from '../servicios/fechas.js'
import { correoValido, leerPesos, miles } from '../servicios/formato.js'
import { MEDIOS_PAGO } from '../servicios/finanzas.js'
import { numeroLegible, numeroWhatsApp } from '../servicios/whatsapp.js'

export default function FormTurno({ turno, inicial = {}, servicios, alGuardar, alCerrar }) {
  const editando = Boolean(turno)
  const activos = servicios.filter((servicio) => servicio.activo || servicio.id === turno?.servicio_id)
  const primero = activos[0]

  const [datos, setDatos] = useState(() =>
    editando
      ? {
          cliente: turno.cliente,
          telefono: turno.telefono ? numeroLegible(turno.telefono) : '',
          correo: turno.correo || '',
          servicio_id: turno.servicio_id ?? '',
          servicio: turno.servicio,
          fecha: turno.fecha,
          hora: turno.hora,
          duracion: String(turno.duracion),
          precio: miles(turno.precio),
          medio_pago: turno.medio_pago,
          nota: turno.nota,
          estado: turno.estado,
        }
      : {
          cliente: '',
          telefono: '',
          correo: '',
          servicio_id: primero?.id ?? '',
          servicio: primero?.nombre ?? '',
          fecha: inicial.fecha || '',
          hora: inicial.hora || '',
          duracion: String(primero?.duracion ?? 40),
          precio: primero ? miles(primero.precio) : '',
          medio_pago: 'efectivo',
          nota: '',
          estado: 'reservado',
        },
  )
  const cambiar = (campo, valor) => setDatos((actual) => ({ ...actual, [campo]: valor }))
  // Si el turno tiene mail, al guardarlo se le avisa al cliente (confirmacion,
  // cambio de dia u hora, o cancelacion). Panky lo puede apagar.
  const [avisar, setAvisar] = useState(true)

  const [error, setError] = useState('')
  const [superpuesto, setSuperpuesto] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const enCurso = useRef(false)

  // Horarios libres del dia elegido para lo que dura el turno, como sugerencia.
  const [libres, setLibres] = useState(null)
  const duracion = Number(datos.duracion)
  useEffect(() => {
    if (!datos.fecha || !(duracion >= 5)) return undefined
    let vigente = true
    setLibres(null)
    const espera = setTimeout(() => {
      leerHorasLibres(datos.fecha, duracion, turno?.id ?? null)
        .then((horas) => vigente && setLibres(horas))
        .catch(() => vigente && setLibres([]))
    }, 250)
    return () => {
      vigente = false
      clearTimeout(espera)
    }
  }, [datos.fecha, duracion, turno?.id])

  const grupos = useMemo(() => agruparHoras(libres || []), [libres])

  function elegirServicio(valor) {
    const servicio = servicios.find((item) => String(item.id) === valor)
    setDatos((actual) => ({
      ...actual,
      servicio_id: servicio ? servicio.id : '',
      servicio: servicio ? servicio.nombre : actual.servicio,
      duracion: servicio ? String(servicio.duracion) : actual.duracion,
      precio: servicio ? miles(servicio.precio) : actual.precio,
    }))
  }

  async function guardar(evento, forzar = false) {
    evento?.preventDefault()
    if (enCurso.current) return
    const precio = leerPesos(datos.precio)
    if (precio === null) return setError('Revisá el precio.')
    if (datos.correo.trim() && !correoValido(datos.correo)) return setError('Revisá el mail del cliente.')

    enCurso.current = true
    setEnviando(true)
    setError('')
    setSuperpuesto(false)
    try {
      const guardado = await guardarTurno(turno?.id ?? null, {
        cliente: datos.cliente,
        // Se guarda listo para WhatsApp (549...) si se entiende; si no, como lo escribio.
        telefono: numeroWhatsApp(datos.telefono) || datos.telefono,
        correo: datos.correo.trim(),
        avisar,
        servicio_id: datos.servicio_id === '' ? null : datos.servicio_id,
        servicio: datos.servicio,
        fecha: datos.fecha,
        hora: datos.hora,
        duracion: datos.duracion,
        precio,
        medio_pago: datos.medio_pago,
        nota: datos.nota,
        estado: datos.estado,
        forzar,
      })
      alGuardar(guardado, editando)
    } catch (fallo) {
      setError(fallo.message)
      setSuperpuesto(/superpone/i.test(fallo.message))
    } finally {
      enCurso.current = false
      setEnviando(false)
    }
  }

  return (
    <Modal titulo={editando ? 'Editar turno' : 'Anotar turno'} alCerrar={alCerrar} ancho="sm:max-w-lg">
      <form onSubmit={guardar} className="grid grid-cols-1 gap-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="etiqueta">
            Cliente
            <input
              className="campo mt-1.5"
              required
              maxLength={80}
              autoFocus={!editando}
              value={datos.cliente}
              onChange={(evento) => cambiar('cliente', evento.target.value)}
              placeholder="Nombre"
            />
          </label>
          <label className="etiqueta">
            WhatsApp <span className="text-carbon-500">(opcional)</span>
            <input
              className="campo mt-1.5"
              type="tel"
              inputMode="tel"
              maxLength={24}
              value={datos.telefono}
              onChange={(evento) => cambiar('telefono', evento.target.value)}
              placeholder="388 512 3456"
            />
          </label>
          <label className="etiqueta sm:col-span-2">
            Mail <span className="text-carbon-500">(opcional: le llegan los avisos del turno)</span>
            <input
              className="campo mt-1.5"
              type="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={120}
              value={datos.correo}
              onChange={(evento) => cambiar('correo', evento.target.value)}
              placeholder="cliente@gmail.com"
            />
          </label>
        </div>

        <label className="etiqueta">
          Servicio
          <select
            className="campo mt-1.5"
            value={datos.servicio_id === '' ? '' : String(datos.servicio_id)}
            onChange={(evento) => elegirServicio(evento.target.value)}
          >
            {activos.map((servicio) => (
              <option key={servicio.id} value={servicio.id}>
                {servicio.nombre} · ${miles(servicio.precio)} · {servicio.duracion} min
              </option>
            ))}
            <option value="">Otro (escribirlo)</option>
          </select>
        </label>
        {datos.servicio_id === '' && (
          <label className="etiqueta">
            Nombre del servicio
            <input
              className="campo mt-1.5"
              maxLength={60}
              value={datos.servicio}
              onChange={(evento) => cambiar('servicio', evento.target.value)}
              placeholder="Ej: Perfilado de barba"
            />
          </label>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="etiqueta">
            Día
            <input
              className="campo mt-1.5"
              type="date"
              required
              value={datos.fecha}
              onChange={(evento) => cambiar('fecha', evento.target.value)}
            />
          </label>
          <label className="etiqueta">
            Hora
            <input
              className="campo cifras mt-1.5"
              type="time"
              step="300"
              required
              value={datos.hora}
              onChange={(evento) => cambiar('hora', evento.target.value)}
            />
          </label>
        </div>

        {datos.fecha && (
          <div className="rounded-xl bg-carbon-850 p-3">
            <p className="text-xs font-medium text-carbon-300">
              Horarios libres para {duracion >= 5 ? `${duracion} min` : 'este turno'}
            </p>
            {libres === null ? (
              <p className="mt-2 text-xs text-carbon-500">Buscando...</p>
            ) : !libres.length ? (
              <p className="mt-2 text-xs text-carbon-500">No hay huecos libres ese día. Podés poner la hora igual.</p>
            ) : (
              <div className="mt-2 grid gap-2">
                {grupos.map((grupo) => (
                  <div key={grupo.nombre} className="flex flex-wrap gap-1.5">
                    {grupo.horas.map((hora) => (
                      <button
                        key={hora}
                        type="button"
                        aria-pressed={datos.hora === hora}
                        onClick={() => cambiar('hora', hora)}
                        className="opcion cifras px-2.5 py-1 text-xs font-semibold"
                      >
                        {hora}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="etiqueta">
            Dura (minutos)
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
            {datos.hora && duracion >= 5 && (
              <span className="mt-1 block text-[11px] text-carbon-500">Termina {horaFin(datos.hora, duracion)} hs</span>
            )}
          </label>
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
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="etiqueta">
            Cómo pagó
            <select className="campo mt-1.5" value={datos.medio_pago} onChange={(evento) => cambiar('medio_pago', evento.target.value)}>
              {Object.entries(MEDIOS_PAGO).map(([clave, nombre]) => (
                <option key={clave} value={clave}>
                  {nombre}
                </option>
              ))}
            </select>
          </label>
          {editando && (
            <label className="etiqueta">
              Estado
              <select className="campo mt-1.5" value={datos.estado} onChange={(evento) => cambiar('estado', evento.target.value)}>
                <option value="reservado">Confirmado / atendido</option>
                <option value="ausente">No vino</option>
                <option value="cancelado">Cancelado</option>
              </select>
            </label>
          )}
        </div>

        <label className="etiqueta">
          Nota <span className="text-carbon-500">(solo la ves vos)</span>
          <textarea
            className="campo mt-1.5 min-h-16 resize-y"
            maxLength={300}
            value={datos.nota}
            onChange={(evento) => cambiar('nota', evento.target.value)}
            placeholder="Ej: viene con el hijo, degradé bajo"
          />
        </label>

        {datos.correo.trim() && (
          <label className="flex items-start gap-2.5 text-sm text-carbon-300">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 shrink-0 accent-rojo"
              checked={avisar}
              onChange={(evento) => setAvisar(evento.target.checked)}
            />
            <span>
              Avisarle por mail
              <span className="block text-xs text-carbon-500">
                {editando
                  ? 'Si cambiás el día, la hora o el servicio, o lo cancelás, le llega un mail.'
                  : 'Le llega la confirmación del turno y, el día anterior, un recordatorio.'}
              </span>
            </span>
          </label>
        )}

        {error && (
          <div role="alert" className="rounded-xl border border-rojo/40 bg-rojo/10 px-3.5 py-2.5 text-sm text-crema">
            {error}
            {superpuesto && (
              <button
                type="button"
                className="boton boton-borde boton-chico mt-2.5 w-full"
                disabled={enviando}
                onClick={() => guardar(null, true)}
              >
                Guardar igual (los dos turnos a la vez)
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button type="button" className="boton boton-borde" onClick={alCerrar} disabled={enviando}>
            Cancelar
          </button>
          <button type="submit" className="boton boton-crema" disabled={enviando}>
            {enviando ? 'Guardando...' : editando ? 'Guardar cambios' : 'Anotar turno'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
