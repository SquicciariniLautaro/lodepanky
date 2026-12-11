// publico/useMisTurnos.js
// De donde salen los turnos del cliente: los codigos guardados en su celular y
// el que trae su link personal (/#turno=CODIGO). El link se puede abrir desde
// cualquier celular; a partir de ahi ese celular tambien lo recuerda.

import { useCallback, useEffect, useRef, useState } from 'react'
import { MODO_PRUEBA, leerMisTurnos } from '../api.js'
import { codigoDelEnlace } from '../servicios/whatsapp.js'
import { codigosGuardados, olvidarTurnos, recordarTurno } from './memoria.js'

const NO_ESTA = MODO_PRUEBA
  ? 'Este es el boceto: los turnos de prueba se borran al recargar, por eso este link ya no lo encuentra. En la página real acá aparece el turno.'
  : 'No encontramos el turno de ese link. Puede que la barbería lo haya borrado.'

export function useMisTurnos() {
  // null = todavia no se leyeron.
  const [turnos, setTurnos] = useState(null)
  const [error, setError] = useState('')
  const [sinEncontrar, setSinEncontrar] = useState('')
  const [abierta, setAbierta] = useState(false)
  const pedido = useRef(0)
  // El codigo del ultimo link abierto, para avisar si ese turno no aparece.
  const delEnlace = useRef('')

  const leer = useCallback(async () => {
    pedido.current += 1
    const este = pedido.current
    setError('')
    const codigos = codigosGuardados()
    try {
      const leidos = codigos.length ? await leerMisTurnos(codigos) : []
      // Si mientras tanto se pidio de nuevo, vale la respuesta mas nueva.
      if (este !== pedido.current) return
      setTurnos(leidos)
      const existen = new Set(leidos.map((turno) => turno.codigo))
      // Los que Panky borro no hace falta seguir guardandolos.
      const borrados = codigos.filter((codigo) => !existen.has(codigo))
      if (borrados.length) olvidarTurnos(borrados)
      setSinEncontrar(delEnlace.current && !existen.has(delEnlace.current) ? NO_ESTA : '')
    } catch (fallo) {
      if (este === pedido.current) setError(fallo.message)
    }
  }, [])

  useEffect(() => {
    function alAbrirEnlace() {
      const codigo = codigoDelEnlace(window.location.hash)
      if (!codigo) return false
      recordarTurno(codigo)
      delEnlace.current = codigo
      // Se saca el codigo de la direccion: si despues comparte la pagina, no
      // manda su turno sin querer.
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
      setAbierta(true)
      leer()
      return true
    }
    // Al volver a la pagina se releen: Panky pudo haber movido el turno.
    const alVolver = () => document.visibilityState === 'visible' && leer()

    if (!alAbrirEnlace()) leer()
    window.addEventListener('hashchange', alAbrirEnlace)
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      window.removeEventListener('hashchange', alAbrirEnlace)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [leer])

  return {
    turnos,
    error,
    sinEncontrar,
    abierta,
    leer,
    abrir: () => setAbierta(true),
    cerrar: () => {
      setAbierta(false)
      delEnlace.current = ''
      setSinEncontrar('')
    },
  }
}
