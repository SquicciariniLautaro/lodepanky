// panel/DetalleTurno.jsx
// Un turno abierto: sus datos y todo lo que se puede hacer con el (escribirle
// por WhatsApp, editarlo, marcar que no vino, cancelarlo o borrarlo).

import { useState } from 'react'
import { cambiarEstadoTurno, eliminarTurno } from '../apiAdmin.js'
import IconoWhatsApp from '../componentes/IconoWhatsApp.jsx'
import Modal, { Confirmar } from '../componentes/Modal.jsx'
import { copiar, enlaceTurno } from '../enlaces.js'
import { estadoDeTurno } from '../servicios/agenda.js'
import { duracionTexto, fechaLarga, horaFin } from '../servicios/fechas.js'
import { pesos } from '../servicios/formato.js'
import { MEDIOS_PAGO } from '../servicios/finanzas.js'
import {
  capitalizar, enlaceWhatsApp, mensajeConfirmacion, mensajeRecordatorio, numeroLegible, numeroWhatsApp,
} from '../servicios/whatsapp.js'
import { useAccion } from './useAccion.js'
import { EtiquetaEstado } from './EtiquetaEstado.jsx'

export default function DetalleTurno({ turno, ahora, negocio, alEditar, alCambiar, alCerrar }) {
  const estado = estadoDeTurno(turno, ahora)
  const [ocupado, ejecutar] = useAccion()
  const [borrando, setBorrando] = useState(false)
  const [cancelando, setCancelando] = useState(false)

  const numero = numeroWhatsApp(turno.telefono)
  // El link personal del cliente va en el mensaje: con eso ve o cancela su turno.
  const enlace = enlaceTurno(turno.codigo)
  const mensaje = (turno.origen === 'panel' ? mensajeConfirmacion : mensajeRecordatorio)(turno, negocio, enlace)

  function cambiarEstado(nuevo, exito) {
    ejecutar(() => cambiarEstadoTurno(turno.id, nuevo), {
      exito,
      alTerminar: () => {
        alCambiar()
        alCerrar()
      },
    })
  }

  return (
    <Modal titulo={turno.cliente} alCerrar={alCerrar}>
      <div className="flex flex-wrap items-center gap-2">
        <EtiquetaEstado estado={estado} />
        <span className="rounded-full bg-carbon-800 px-2.5 py-0.5 text-[11px] font-medium text-carbon-300">
          {turno.origen === 'web' ? 'Lo sacó desde la página' : 'Anotado por vos'}
        </span>
        {turno.cancelado_por === 'cliente' && (
          <span className="rounded-full bg-carbon-800 px-2.5 py-0.5 text-[11px] font-medium text-carbon-300">
            Lo canceló el cliente
          </span>
        )}
      </div>

      <dl className="mt-4 divide-y divide-carbon-800 text-sm">
        <Fila nombre="Día" valor={capitalizar(fechaLarga(turno.fecha))} />
        <Fila nombre="Hora" valor={`${turno.hora} a ${horaFin(turno.hora, turno.duracion)} hs (${duracionTexto(turno.duracion)})`} />
        <Fila nombre="Servicio" valor={turno.servicio} />
        <Fila nombre="Precio" valor={`${pesos(turno.precio)} · ${MEDIOS_PAGO[turno.medio_pago]}`} />
        <Fila nombre="WhatsApp" valor={turno.telefono ? numeroLegible(turno.telefono) : 'Sin número'} />
        <Fila
          nombre="Mail"
          valor={
            turno.correo ? (
              <a href={`mailto:${turno.correo}`} className="enlace-raya break-all">
                {turno.correo}
              </a>
            ) : (
              'Sin mail'
            )
          }
        />
        {turno.nota && <Fila nombre="Nota" valor={turno.nota} />}
      </dl>

      <div className="mt-5 grid gap-2">
        {numero && turno.estado === 'reservado' && (
          <a
            href={enlaceWhatsApp(numero, estado === 'proximo' ? mensaje : '')}
            target="_blank"
            rel="noopener noreferrer"
            className="boton boton-verde w-full"
          >
            <IconoWhatsApp className="h-4.5 w-4.5" />
            {estado === 'proximo'
              ? turno.origen === 'panel'
                ? 'Mandarle la confirmación'
                : 'Mandarle un recordatorio'
              : 'Escribirle por WhatsApp'}
          </a>
        )}
        {estado === 'proximo' && (
          <button
            type="button"
            className="boton boton-borde w-full"
            disabled={ocupado}
            onClick={() =>
              ejecutar(() => copiar(enlace), { exito: 'Link copiado: pegáselo en el chat al cliente' })
            }
          >
            Copiar el link del turno
          </button>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="boton boton-crema" onClick={alEditar} disabled={ocupado}>
            Editar
          </button>
          {turno.estado === 'reservado' ? (
            <button
              type="button"
              className="boton boton-borde"
              disabled={ocupado}
              onClick={() => cambiarEstado('ausente', 'Marcado: no vino')}
            >
              No vino
            </button>
          ) : (
            <button
              type="button"
              className="boton boton-borde"
              disabled={ocupado}
              onClick={() => cambiarEstado('reservado', turno.estado === 'ausente' ? 'Marcado: vino' : 'Turno confirmado de nuevo')}
            >
              {turno.estado === 'ausente' ? 'Sí vino' : 'Volver a confirmar'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          {turno.estado !== 'cancelado' ? (
            <button type="button" className="boton boton-peligro" disabled={ocupado} onClick={() => setCancelando(true)}>
              Cancelar turno
            </button>
          ) : (
            <span />
          )}
          <button type="button" className="boton boton-peligro" disabled={ocupado} onClick={() => setBorrando(true)}>
            Borrar
          </button>
        </div>
      </div>

      {cancelando && (
        <Confirmar
          titulo="¿Cancelar este turno?"
          textoBoton="Sí, cancelar"
          peligro
          exito="Turno cancelado"
          alConfirmar={async () => {
            await cambiarEstadoTurno(turno.id, 'cancelado')
            alCambiar()
            alCerrar()
          }}
          alCerrar={() => setCancelando(false)}
        >
          El horario de las {turno.hora} queda libre para otro cliente. El turno sigue en la agenda tachado, por si querés
          volver a confirmarlo.
          {turno.correo
            ? ' Al cliente le llega un mail avisándole.'
            : numero && ' No tiene mail: acordate de avisarle por WhatsApp.'}
        </Confirmar>
      )}

      {borrando && (
        <Confirmar
          titulo="¿Borrar el turno?"
          textoBoton="Borrar"
          peligro
          exito="Turno borrado"
          alConfirmar={async () => {
            await eliminarTurno(turno.id)
            alCambiar()
            alCerrar()
          }}
          alCerrar={() => setBorrando(false)}
        >
          Se borra para siempre y deja de contar en las finanzas. Al cliente no le llega ningún aviso. Si el cliente no
          viene, mejor usá “Cancelar” o “No vino”.
        </Confirmar>
      )}
    </Modal>
  )
}

function Fila({ nombre, valor }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-carbon-400">{nombre}</dt>
      <dd className="min-w-0 text-right font-medium break-words">{valor}</dd>
    </div>
  )
}
