// servicios/correos.js
// Los mails que manda la barberia: el asunto, el texto y el diseno de cada uno.
// Los usa el servidor (web/api/avisos.js); aca no se manda nada.
//
// Cada aviso llega de la base con { tipo, para, datos } (ver la tabla
// "avisos" en supabase/migrations/). "datos" es una foto del turno.

import { enlaceCalendario, enlaceMapa } from './agenda.js'
import { duracionTexto, fechaLarga, horaFin } from './fechas.js'
import { pesos } from './formato.js'
import { capitalizar, enlaceDeTurno, enlaceWhatsApp, numeroLegible, primerNombre } from './whatsapp.js'

// Colores del local (los mismos de la pagina).
const COLOR = {
  fondo: '#0e0e10',
  tarjeta: '#151517',
  linea: '#2c2c31',
  texto: '#f4f0e8',
  suave: '#b4b4bc',
  apagado: '#8a8a94',
  rojo: '#d4202f',
  azul: '#2a5bd7',
}
const LETRA = "Poppins, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"

// Lo que escribe la gente (nombres, servicios) nunca entra al mail como HTML.
export function escapar(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, (letra) => `&#${letra.charCodeAt(0)};`)
}

// "martes 22 de diciembre, 10:00 hs"
const cuando = (datos) => `${fechaLarga(datos.fecha)}, ${datos.hora} hs`

// Arma el mail de un aviso. "sitio" es la direccion de la pagina, sin barra
// al final (https://lodepanky.vercel.app).
// Devuelve { asunto, html, texto, responderA }.
export function armarCorreo({ tipo, datos }, sitio) {
  const negocio = datos.negocio || {}
  const enlace = enlaceDeTurno(`${sitio}/`, datos.codigo)
  const nombre = primerNombre(datos.cliente)
  const pie = { negocio, sitio }

  const filasTurno = [
    ['Día', capitalizar(fechaLarga(datos.fecha))],
    ['Hora', `${datos.hora} a ${horaFin(datos.hora, datos.duracion)} hs`],
    ['Servicio', `${datos.servicio} · ${duracionTexto(datos.duracion)}`],
    ['Precio', pesos(datos.precio)],
    negocio.direccion ? ['Dónde', { texto: negocio.direccion, enlace: enlaceMapa(negocio.direccion) }] : null,
  ]

  switch (tipo) {
    case 'reserva':
      return armar(pie, {
        asunto: `Tu turno en ${negocio.nombre}: ${cuando(datos)}`,
        titulo: '¡Turno confirmado!',
        intro: `Hola ${nombre}, te esperamos. Estos son los datos de tu turno:`,
        filas: filasTurno,
        boton: { texto: 'Ver o cancelar mi turno', enlace },
        extra: { texto: 'Agendarlo en mi calendario', enlace: enlaceCalendario(datos, negocio) },
        nota: 'Se paga en el local. Si no podés venir, cancelalo desde el botón así le damos el lugar a otro.',
      })

    case 'recordatorio':
      return armar(pie, {
        asunto: `Mañana tenés turno en ${negocio.nombre}, ${datos.hora} hs`,
        titulo: 'Te esperamos mañana',
        intro: `Hola ${nombre}, te recordamos tu turno:`,
        filas: filasTurno,
        boton: { texto: 'Ver o cancelar mi turno', enlace },
        nota: 'Si no podés venir, cancelalo desde el botón así le damos el lugar a otro. ¡Gracias!',
      })

    case 'cambio': {
      const antes = datos.antes || {}
      return armar(pie, {
        asunto: `Cambió tu turno en ${negocio.nombre}: ahora es el ${cuando(datos)}`,
        titulo: 'Tu turno cambió',
        intro: `Hola ${nombre}, ${negocio.nombre} cambió tu turno. Ya no es el ${cuando(antes)}${
          antes.servicio && antes.servicio !== datos.servicio ? ` (${antes.servicio})` : ''
        }. Ahora queda así:`,
        filas: filasTurno,
        boton: { texto: 'Ver o cancelar mi turno', enlace },
        nota: 'Si el nuevo horario no te queda bien, cancelalo desde el botón o escribinos por WhatsApp.',
      })
    }

    case 'cancelado_local':
      return armar(pie, {
        asunto: `Se canceló tu turno del ${cuando(datos)}`,
        titulo: 'Tu turno se canceló',
        intro: `Hola ${nombre}, ${negocio.nombre} tuvo que cancelar tu turno del ${cuando(datos)} (${datos.servicio}). Disculpá las molestias.`,
        boton: { texto: 'Sacar otro turno', enlace: `${sitio}/` },
        nota: 'Si tenés alguna duda, escribinos por WhatsApp.',
      })

    case 'cancelado_cliente':
      return armar(pie, {
        asunto: `Cancelaste tu turno del ${cuando(datos)}`,
        titulo: 'Turno cancelado',
        intro: `Hola ${nombre}, cancelaste tu turno del ${cuando(datos)} (${datos.servicio}). El horario quedó libre para otro cliente.`,
        boton: { texto: 'Sacar otro turno', enlace: `${sitio}/` },
        nota: 'Si no fuiste vos, escribinos por WhatsApp.',
      })

    case 'local_nuevo':
    case 'local_cancelado': {
      const nuevo = tipo === 'local_nuevo'
      return armar(
        { ...pie, paraElLocal: true },
        {
          asunto: `${nuevo ? 'Nuevo turno' : 'Canceló'}: ${datos.cliente}, ${cuando(datos)}`,
          titulo: nuevo ? 'Nuevo turno desde la página' : 'Un cliente canceló su turno',
          intro: nuevo
            ? `${datos.cliente} sacó un turno desde la página. Ya está en tu agenda.`
            : `${datos.cliente} canceló su turno. El horario quedó libre en la página.`,
          filas: [
            ['Cliente', datos.cliente],
            datos.telefono
              ? ['WhatsApp', { texto: numeroLegible(datos.telefono), enlace: enlaceWhatsApp(datos.telefono) }]
              : null,
            datos.correo ? ['Mail', datos.correo] : null,
            ...filasTurno.slice(0, 4),
          ],
          boton: { texto: 'Abrir el panel', enlace: `${sitio}/admin` },
          // Si Panky responde el mail, le llega al cliente.
          responderA: datos.correo || undefined,
        },
      )
    }

    default:
      throw new Error(`Tipo de aviso desconocido: ${tipo}`)
  }
}

// El mail con el link para elegir la contraseña del panel. "primeraVez" cambia
// el texto: todavia no tenia contraseña (recien lo dieron de alta).
export function armarCorreoClave({ enlace, negocio = {}, primeraVez = false }, sitio) {
  const nombre = negocio.nombre || 'Lo de Panky'
  return armar(
    { negocio: { ...negocio, nombre }, sitio, paraElLocal: true },
    {
      asunto: primeraVez ? `Elegí tu contraseña para el panel de ${nombre}` : `Cambiar la contraseña del panel de ${nombre}`,
      titulo: primeraVez ? 'Elegí tu contraseña' : 'Cambiá tu contraseña',
      intro: primeraVez
        ? 'Ya podés usar el panel para ver tus turnos y finanzas. Tocá el botón para elegir tu contraseña.'
        : 'Pediste cambiar la contraseña del panel. Tocá el botón para elegir una nueva.',
      boton: { texto: 'Elegir mi contraseña', enlace },
      nota: 'El link sirve una sola vez y vence en una hora. Si no lo pediste vos, ignorá este mail: tu contraseña sigue igual.',
    },
  )
}

// --- Diseno ------------------------------------------------------------------

function armar({ negocio, sitio, paraElLocal = false }, contenido) {
  const { asunto, titulo, intro, filas = [], boton, extra, nota, responderA } = contenido
  const lista = filas.filter(Boolean)

  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<title>${escapar(asunto)}</title>
</head>
<body style="margin:0;padding:0;background:${COLOR.fondo};">
<div style="display:none;max-height:0;overflow:hidden;">${escapar(intro)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLOR.fondo};">
<tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:${COLOR.tarjeta};border:1px solid ${COLOR.linea};border-radius:18px;overflow:hidden;font-family:${LETRA};color:${COLOR.texto};">
<tr><td style="height:8px;line-height:8px;font-size:0;background:repeating-linear-gradient(-45deg,${COLOR.rojo} 0 12px,${COLOR.texto} 12px 24px,${COLOR.azul} 24px 36px,${COLOR.texto} 36px 48px);background-color:${COLOR.rojo};">&nbsp;</td></tr>
<tr><td align="center" style="padding:28px 28px 8px;">
<img src="${escapar(sitio)}/logo.jpg" width="76" height="76" alt="${escapar(negocio.nombre)}" style="display:block;width:76px;height:76px;border-radius:50%;border:1px solid ${COLOR.linea};">
<p style="margin:16px 0 0;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:${COLOR.apagado};">${escapar(negocio.nombre)} · Barbería Studio</p>
<h1 style="margin:8px 0 0;font-size:26px;line-height:1.2;font-weight:700;color:${COLOR.texto};">${escapar(titulo)}</h1>
</td></tr>
<tr><td style="padding:12px 28px 0;font-size:15px;line-height:1.6;color:${COLOR.suave};text-align:center;">${escapar(intro)}</td></tr>
${lista.length ? `<tr><td style="padding:20px 28px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;">
${lista.map(fila).join('\n')}
</table>
</td></tr>` : ''}
${boton ? `<tr><td align="center" style="padding:26px 28px 0;">
<a href="${escapar(boton.enlace)}" style="display:inline-block;background:${COLOR.rojo};color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:14px 28px;border-radius:999px;">${escapar(boton.texto)}</a>
</td></tr>` : ''}
${extra ? `<tr><td align="center" style="padding:14px 28px 0;font-size:13px;">
<a href="${escapar(extra.enlace)}" style="color:${COLOR.texto};text-decoration:underline;">${escapar(extra.texto)}</a>
</td></tr>` : ''}
${nota ? `<tr><td style="padding:22px 28px 0;font-size:13px;line-height:1.6;color:${COLOR.apagado};text-align:center;">${escapar(nota)}</td></tr>` : ''}
<tr><td style="padding:28px 28px 26px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${COLOR.linea};font-size:12px;line-height:1.6;color:${COLOR.apagado};">
<tr><td style="padding-top:18px;text-align:center;">
${escapar(negocio.nombre)}${negocio.direccion ? ` · ${escapar(negocio.direccion)}` : ''}<br>
${!paraElLocal && negocio.whatsapp ? `<a href="${escapar(enlaceWhatsApp(negocio.whatsapp))}" style="color:${COLOR.suave};">WhatsApp ${escapar(numeroLegible(negocio.whatsapp))}</a> · ` : ''}<a href="${escapar(sitio)}/" style="color:${COLOR.suave};">Sacar turno</a>
</td></tr>
</table>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`

  // La version en texto, para los programas de mail que no muestran HTML.
  const texto = [
    titulo,
    '',
    intro,
    '',
    ...lista.map(([nombre, valor]) => `${nombre}: ${typeof valor === 'object' ? valor.texto : valor}`),
    lista.length ? '' : null,
    boton ? `${boton.texto}: ${boton.enlace}` : null,
    nota ? `\n${nota}` : null,
    '',
    `${negocio.nombre}${negocio.direccion ? ` · ${negocio.direccion}` : ''}`,
    !paraElLocal && negocio.whatsapp ? `WhatsApp: ${numeroLegible(negocio.whatsapp)}` : null,
  ]
    .filter((linea) => linea !== null)
    .join('\n')

  return { asunto, html, texto, responderA }
}

function fila([nombre, valor]) {
  const contenido =
    typeof valor === 'object'
      ? `<a href="${escapar(valor.enlace)}" style="color:${COLOR.texto};">${escapar(valor.texto)}</a>`
      : escapar(valor)
  return `<tr>
<td style="padding:11px 0;border-bottom:1px solid ${COLOR.linea};color:${COLOR.apagado};white-space:nowrap;vertical-align:top;">${escapar(nombre)}</td>
<td style="padding:11px 0 11px 16px;border-bottom:1px solid ${COLOR.linea};color:${COLOR.texto};font-weight:600;text-align:right;">${contenido}</td>
</tr>`
}
