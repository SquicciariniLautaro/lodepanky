// panel/FormMovimiento.jsx
// Anotar o editar un gasto (alquiler, productos, luz...) o un ingreso que no
// es un turno (venta de una cera, una propina).

import { useState } from 'react'
import { guardarMovimiento } from '../apiAdmin.js'
import Modal from '../componentes/Modal.jsx'
import { leerPesos, miles } from '../servicios/formato.js'
import { CATEGORIAS_GASTO, CATEGORIAS_INGRESO, MEDIOS_PAGO } from '../servicios/finanzas.js'
import { useAccion } from './useAccion.js'

export default function FormMovimiento({ movimiento, tipo, hoy, alGuardar, alCerrar }) {
  const editando = Boolean(movimiento)
  const [datos, setDatos] = useState(() =>
    editando
      ? { ...movimiento, monto: miles(movimiento.monto) }
      : {
          fecha: hoy,
          tipo,
          categoria: (tipo === 'gasto' ? CATEGORIAS_GASTO : CATEGORIAS_INGRESO)[0],
          detalle: '',
          monto: '',
          medio_pago: 'efectivo',
        },
  )
  const cambiar = (campo, valor) => setDatos((actual) => ({ ...actual, [campo]: valor }))
  const [ocupado, ejecutar] = useAccion()

  const categorias = datos.tipo === 'gasto' ? CATEGORIAS_GASTO : CATEGORIAS_INGRESO
  // Si al editar tiene una categoria que ya no esta en la lista, se agrega para no perderla.
  const opciones = categorias.includes(datos.categoria) ? categorias : [datos.categoria, ...categorias]

  function guardar(evento) {
    evento.preventDefault()
    ejecutar(
      async () => {
        const monto = leerPesos(datos.monto)
        if (!monto || monto <= 0) throw new Error('Escribí el monto.')
        await guardarMovimiento(movimiento?.id ?? null, { ...datos, monto })
      },
      { exito: editando ? 'Cambios guardados' : datos.tipo === 'gasto' ? 'Gasto anotado' : 'Ingreso anotado', alTerminar: alGuardar },
    )
  }

  return (
    <Modal
      titulo={editando ? 'Editar movimiento' : datos.tipo === 'gasto' ? 'Anotar gasto' : 'Anotar ingreso'}
      alCerrar={alCerrar}
    >
      <form onSubmit={guardar} className="grid grid-cols-1 gap-4">
        {editando && (
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo">
            {['gasto', 'ingreso'].map((opcion) => (
              <button
                key={opcion}
                type="button"
                role="radio"
                aria-checked={datos.tipo === opcion}
                onClick={() =>
                  setDatos((actual) => ({
                    ...actual,
                    tipo: opcion,
                    categoria: (opcion === 'gasto' ? CATEGORIAS_GASTO : CATEGORIAS_INGRESO)[0],
                  }))
                }
                className="opcion py-2 text-sm font-semibold capitalize"
              >
                {opcion}
              </button>
            ))}
          </div>
        )}

        <label className="etiqueta">
          Monto
          <span className="relative mt-1.5 block">
            <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-carbon-400">$</span>
            <input
              className="campo cifras pl-7 text-lg"
              inputMode="numeric"
              autoFocus
              required
              value={datos.monto}
              onChange={(evento) => cambiar('monto', evento.target.value)}
              placeholder="0"
            />
          </span>
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="etiqueta">
            Categoría
            <select className="campo mt-1.5" value={datos.categoria} onChange={(evento) => cambiar('categoria', evento.target.value)}>
              {opciones.map((categoria) => (
                <option key={categoria}>{categoria}</option>
              ))}
            </select>
          </label>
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
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="etiqueta">
            Detalle <span className="text-carbon-500">(opcional)</span>
            <input
              className="campo mt-1.5"
              maxLength={160}
              value={datos.detalle}
              onChange={(evento) => cambiar('detalle', evento.target.value)}
              placeholder={datos.tipo === 'gasto' ? 'Ej: cera y gel' : 'Ej: pomada x2'}
            />
          </label>
          <label className="etiqueta">
            Medio de pago
            <select className="campo mt-1.5" value={datos.medio_pago} onChange={(evento) => cambiar('medio_pago', evento.target.value)}>
              {Object.entries(MEDIOS_PAGO).map(([clave, nombre]) => (
                <option key={clave} value={clave}>
                  {nombre}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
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
