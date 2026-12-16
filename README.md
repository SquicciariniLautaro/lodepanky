# Lo de Panky

Turnos online y panel de gestión para Lo de Panky, Barbería Studio (Alberdi 411, Perico,
Jujuy). Reemplaza la agenda de Gamulan. Dos caras sobre la misma base:

- **Página de turnos** (`/`): el cliente elige servicio, día y hora libre, deja su nombre
  WhatsApp y mail, y el turno queda confirmado: le llega por mail, con el recordatorio
  el día anterior. En "Mis turnos" ve y cancela los
  suyos sin registrarse: los recuerda su celular, y cada turno tiene un link personal
  (`/#turno=CODIGO`) que sirve desde cualquier otro. Para cambiar el día o la hora le
  escribe a Panky.
- **Panel de Panky** (`/admin`): agenda del día y de la semana (anotar, editar, cancelar,
  borrar, marcar "no vino"; al cliente le llega un mail con cada cambio), finanzas del mes (facturado,
  gastos, ganancia, por servicio, por medio de pago, clientes frecuentes, planilla para
  Excel) y ajustes (servicios con precio y duración, horarios, días cerrados).

```
Navegador ── HTTPS ──> Frontend (React, en Vercel)
Navegador ── HTTPS ──> Supabase (Postgres + usuarios + permisos)
Navegador ── "hay mails" ──> /api/avisos (Vercel) ── toma los avisos de Supabase ──> Gmail (nodemailer)
```

| Carpeta | Qué es |
| --- | --- |
| `web/` | Frontend: React 19, Vite, Tailwind v4. |
| `web/src/publico/` | Las piezas de la página de turnos: pasos, confirmación, "tus turnos", horarios y contacto. |
| `web/src/tijera/` | La tijera 3D de la portada, modelada por código con three.js. Se descarga después que la página; si el celular no puede con 3D, no se muestra. |
| `web/src/panel/` | Las pantallas del panel: agenda, formulario y detalle de turno, finanzas (con los gráficos) y ajustes. |
| `web/src/servicios/` | Cálculo puro: fechas, agenda (días reservables, huecos libres, estado de cada turno), finanzas, formato de plata, WhatsApp y el texto y diseño de los mails. |
| `web/api/avisos.js` | El servidor de mails (nodemailer). La base anota cada aviso; esto los manda. Lo llama la página después de cada acción y un cron diario para los recordatorios. |
| `supabase/migrations/` | El esquema de la base, sus permisos y el cálculo de horarios libres, en archivos numerados. |
| `supabase/datos_prueba.sql` | Turnos y gastos inventados para el modo prueba. Nunca se corre en Supabase. |

La seguridad vive en la base: un visitante solo puede llamar a cinco funciones
(`datos_publicos`, `horarios_libres`, `reservar_turno`, `mis_turnos`, `cancelar_mi_turno`)
y ninguna devuelve datos de otros clientes. Las tablas no se pueden leer ni tocar desde
afuera; todo lo del panel son funciones que primero preguntan `es_admin()`.

Los horarios libres los calcula la base (`horas_libres_internas`): cada "intervalo" minutos
desde que abre cada franja, más el horario justo en que termina cada turno tomado, sin
pisar otros turnos ni bloqueos. Dos personas que reservan el mismo horario a la vez quedan
en fila: entra una sola.

Un turno reservado cuya hora ya pasó cuenta como atendido y suma a lo facturado: Panky
solo marca los que no vinieron.

## Trabajar en local

Hace falta Node 22 o más nuevo.

```bash
cd web
npm install
npm run dev:prueba     # todo el sitio con datos inventados, sin Supabase
```

Para trabajar contra el Supabase real: copiar `.env.ejemplo` como `.env.local`, completar
los dos valores y usar `npm run dev`.

## Comandos (en `web/`)

| Comando | Para qué |
| --- | --- |
| `npm run dev:prueba` | Abre el sitio con una base de mentira en el navegador (las migraciones reales + `datos_prueba.sql`). El panel acepta cualquier correo y contraseña. Vuelve a cero al recargar. |
| `npm run probar` | Prueba las funciones de cálculo. No necesita base. |
| `npm run probar-base` | Aplica las migraciones (dos veces) en un Postgres dentro de tu PC y revisa permisos, horarios libres, reservas simultáneas, panel y finanzas. |
| `npm run probar-seguridad` | Pruebas de seguridad contra el proyecto real de Supabase, como visitante. |
| `npm run lint` | Revisa el código. |
| `npm run build` | Compila el sitio real en `web/dist`. |
| `npm run build:demo` | Compila el boceto para GitHub Pages: modo prueba incluido y todo dentro de `/lodepanky/`. |

## Boceto para el cliente

Cada push a `main` publica en GitHub Pages
(`https://squicciarinilautaro.github.io/lodepanky/`) una versión de muestra que funciona
entera sin Supabase, con los turnos inventados de `datos_prueba.sql`. Lo hace
`.github/workflows/boceto.yml`, que antes corre el lint y las pruebas.

## Publicar

Ver [DESPLIEGUE.md](DESPLIEGUE.md).
