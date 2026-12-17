// tijera/Tijera.jsx
// El lugar de un adorno 3D en la pagina: modelo="tijera" o "poste". Se
// descarga cuando la pagina ya esta lista, y si el celular no puede con 3D (o
// el cliente ahorra datos) no se muestra y la pagina queda igual.

import { useEffect, useRef, useState } from 'react'

export default function Tijera({ modelo = 'tijera', className = '' }) {
  const marco = useRef(null)
  const tijera = useRef(null)
  const [lista, setLista] = useState(false)

  useEffect(() => {
    if (navigator.connection?.saveData) return undefined
    let vigente = true
    // Un lienzo nuevo cada vez: uno que ya solto su 3D no se puede volver a usar.
    const lienzo = document.createElement('canvas')
    lienzo.className = 'block h-full w-full'
    marco.current.append(lienzo)

    const espera = setTimeout(async () => {
      try {
        const { crearPoste, crearTijera } = await import('./escena.js')
        if (!vigente) return
        tijera.current = (modelo === 'poste' ? crearPoste : crearTijera)(lienzo, {
          quieta: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          alDibujar: () => setLista(true),
        })
      } catch {
        // Sin 3D o sin senal: la pagina sigue sin el adorno.
      }
    }, 150)

    return () => {
      vigente = false
      clearTimeout(espera)
      tijera.current?.destruir()
      tijera.current = null
      lienzo.remove()
    }
  }, [modelo])

  return (
    <div
      ref={marco}
      aria-hidden="true"
      onClick={() => tijera.current?.toque()}
      className={`cursor-pointer transition-[opacity,scale] duration-700 ease-out ${lista ? 'scale-100 opacity-100' : 'scale-90 opacity-0'} ${className}`}
    />
  )
}
