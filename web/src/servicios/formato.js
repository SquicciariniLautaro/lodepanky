// servicios/formato.js
// Como se muestran la plata y los numeros.

const PESOS = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 })

// 15000 -> "$15.000"
export function pesos(monto) {
  const numero = Number(monto) || 0
  return `${numero < 0 ? '-' : ''}$${PESOS.format(Math.abs(Math.round(numero)))}`
}

// 15000 -> "15.000" (sin el signo)
export function miles(numero) {
  return PESOS.format(Math.round(Number(numero) || 0))
}

// Lo que se escribe en un campo de plata ("15.000", "15000,50") -> numero o null.
export function leerPesos(texto) {
  const limpio = String(texto ?? '')
    .trim()
    .replace(/\$/g, '')
    .replace(/\./g, '')
    .replace(',', '.')
  if (limpio === '') return null
  const numero = Number(limpio)
  return Number.isFinite(numero) ? numero : null
}

// Porcentaje de cambio entre dos montos, o null si no se puede calcular.
export function variacion(actual, anterior) {
  if (!anterior) return null
  return Math.round(((actual - anterior) / anterior) * 100)
}

// Un mail con forma de mail (la base vuelve a revisarlo): "algo@algo.algo".
export function correoValido(texto) {
  const limpio = String(texto || '').trim()
  return limpio.length <= 120 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(limpio)
}
