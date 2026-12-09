// publico/Info.jsx
// Donde queda, horarios y contacto.

import IconoWhatsApp from '../componentes/IconoWhatsApp.jsx'
import { NEGOCIO } from '../negocio.js'
import { enlaceMapa, horariosDeLaSemana } from '../servicios/agenda.js'
import { diaSemana } from '../servicios/fechas.js'
import { enlaceWhatsApp, numeroLegible } from '../servicios/whatsapp.js'

export default function Info({ negocio, horarios, hoy }) {
  const semana = horariosDeLaSemana(horarios)

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="tarjeta p-5">
        <p className="rotulo">Horarios</p>
        <dl className="mt-3 grid gap-2.5 text-sm">
          {semana.map((fila) => {
            const incluyeHoy = fila.numeros.includes(diaSemana(hoy))
            return (
              <div key={fila.dias} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                <dt className={incluyeHoy ? 'font-semibold text-crema' : 'text-carbon-300'}>{fila.dias}</dt>
                <dd className={`cifras ${fila.horario === 'Cerrado' ? 'text-carbon-500' : 'text-crema'}`}>{fila.horario}</dd>
              </div>
            )
          })}
        </dl>
      </div>

      <div className="tarjeta grid gap-4 p-5 text-sm">
        {negocio.direccion && (
          <div>
            <p className="rotulo">Dónde estamos</p>
            <a
              href={enlaceMapa(negocio.direccion)}
              target="_blank"
              rel="noopener noreferrer"
              className="enlace-raya mt-1.5 inline-block font-medium"
            >
              {negocio.direccion}
            </a>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <a
            href={enlaceWhatsApp(negocio.whatsapp)}
            target="_blank"
            rel="noopener noreferrer"
            className="boton boton-borde boton-chico"
          >
            <IconoWhatsApp className="h-4 w-4" />
            {numeroLegible(negocio.whatsapp)}
          </a>
          <a href={NEGOCIO.instagram} target="_blank" rel="noopener noreferrer" className="boton boton-borde boton-chico">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
              <circle cx="12" cy="12" r="4" />
              <circle cx="17.2" cy="6.8" r="0.9" fill="currentColor" stroke="none" />
            </svg>
            @lodepanky
          </a>
        </div>
      </div>
    </div>
  )
}
