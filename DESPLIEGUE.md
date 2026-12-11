# Puesta en marcha

Cómo queda repartido:

| Pieza | Dónde vive |
| --- | --- |
| Base de datos, usuarios y permisos | Supabase |
| Frontend (página de turnos y panel) | Vercel |

El navegador habla directo con Supabase. No hay servidor propio en el medio: lo que cada
uno puede ver o cambiar lo deciden los permisos escritos en `supabase/migrations/`.

Los nombres de botones pueden variar según la versión del panel de Supabase.

---

## Paso 1 - Crear el proyecto en Supabase

1. supabase.com → `New project`.
2. *Name*: `lodepanky`. *Region*: `South America (São Paulo)`, la más cercana.
3. *Database Password*: usá `Generate a password` y guardala en un gestor de contraseñas.
   No va en el código ni en ningún chat; el sistema no la usa.
4. `Create new project` y esperá un par de minutos.

A tener en cuenta del plan gratuito: **pausa el proyecto si pasa una semana sin uso** (con
clientes reservando todos los días no debería pasar) y no hace copias de seguridad
automáticas. Antes de usarlo en serio conviene definir cómo se hacen las copias (o pasar a Pro).

## Paso 2 - Crear las tablas y los permisos

Las migraciones están en `supabase/migrations/` y se aplican **en orden**, de a una:

| Orden | Archivo | Qué trae |
| --- | --- | --- |
| 1 | `20261209000000_inicial.sql` | Todo: configuración, servicios (Corte $15.000 · 40 min y Corte y barba $17.000 · 45 min), horarios (los mismos que tenía en Gamulan), días cerrados, turnos, gastos, administradores, el cálculo de horarios libres, las funciones de la página y del panel, y los permisos. |

Para cada una:

1. En el proyecto: `SQL Editor` → `New query`.
2. Abrí el archivo, copiá **todo** el contenido y pegalo.
3. `Run`. Tiene que decir *Success. No rows returned*.

Comprobación: en `Table Editor` aparecen siete tablas (`configuracion`, `servicios`,
`horarios`, `bloqueos`, `turnos`, `movimientos`, `administradores`) y todas dicen
*RLS enabled*.

Cada migración se puede correr dos veces sin romper nada, pero siempre respetando el orden.
**Nunca** pegues `supabase/datos_prueba.sql` en el proyecto real: llena la agenda de
turnos inventados.

## Paso 3 - Cerrar el registro de usuarios

`Authentication` → `Sign In / Providers`:

- **Allow new users to sign up**: apagado. Nadie puede crearse una cuenta solo.
- **Confirm email**: prendido.

## Paso 4 - Crear el usuario de Panky

1. En el `SQL Editor`, con el correo de Panky (en minúsculas):

   ```sql
   insert into public.administradores (correo) values ('correo.de.panky@gmail.com');
   ```

2. `Authentication` → `Users` → `Add user` → `Create new user`:
   - *Email*: el mismo correo.
   - *Password*: la elige Panky, o se la pasás por un canal privado.
   - *Auto Confirm User*: marcado.

Un usuario cuyo correo no figura en `administradores` puede iniciar sesión pero no ve ni
toca nada. Para sumar a otra persona (por ejemplo, un segundo barbero) se repiten los
dos pasos con su correo.

## Paso 5 - Conectar el frontend

1. En Supabase: `Project Settings` → `API Keys` (o el botón `Connect`). Copiá:
   - **Project URL**: `https://xxxxxxxx.supabase.co`
   - **Publishable key** (empieza con `sb_publishable_`). Sirve también la `anon`.

   Nunca copies la `secret` ni la `service_role`: saltean todos los permisos.
2. En Vercel: `Add New` → `Project` → importar el repositorio. *Root Directory*: `web`.
   *Framework*: Vite. Antes de `Deploy`, en `Environment Variables` agregá las dos (para
   *Production* y *Preview*):

   | Variable | Valor |
   | --- | --- |
   | `VITE_SUPABASE_URL` | La *Project URL*. |
   | `VITE_SUPABASE_CLAVE_PUBLICA` | La *publishable key*. |

   Si se agregan después del primer deploy: `Deployments` → en el último, `...` →
   `Redeploy` (Vite lee estas variables al compilar, no al abrir la página).
3. Para trabajar en tu PC: copiá `web/.env.ejemplo` como `web/.env.local` y completá los
   mismos dos valores.

## Paso 6 - Dejarlo como lo quiere Panky

Desde el panel (`/admin` → `Ajustes`):

- Revisar precios y lo que dura cada servicio (arman la agenda).
- Revisar los horarios de atención de cada día.
- Cargar los días que no va a atender (feriados, vacaciones).
- En *Datos y reglas*: el WhatsApp y la dirección del local, cada cuántos minutos se
  ofrece un turno (viene en 40, como tenía en Gamulan) y con cuánta anticipación mínima
  se puede reservar.

## Paso 7 - Respuesta automática de WhatsApp (gratis)

Al reservar, el cliente toca *Recibir mi turno por WhatsApp* y le manda a Panky un mensaje
ya escrito con su turno y su link. Para que le llegue una respuesta sola, en el celular de
Panky, con la app gratuita **WhatsApp Business**:

1. `Herramientas para la empresa` → `Mensaje de ausencia` → activar *Enviar mensaje de ausencia*.
2. Mensaje, por ejemplo: *¡Gracias por escribirnos! Si sacaste tu turno por la página, ya
   está confirmado 💈 Te esperamos en Alberdi 411, Perico. Cualquier cosa te respondemos
   por acá.*
3. *Horario*: `Enviar siempre`.

El celular tiene que estar prendido y con internet. Es el mismo texto para todos los que
escriban, por eso no conviene que diga día ni hora. Probalo desde otro celular antes de
darlo por hecho, incluso escribiendo dos veces seguidas. Los nombres del menú pueden variar
según la versión.

## Paso 8 - Comprobaciones

- [ ] La página muestra los dos servicios con sus precios y deja reservar un turno.
- [ ] Ese turno aparece en `/admin` → `Agenda`, con el cliente y su WhatsApp.
- [ ] En la página, "Tu turno confirmado" → `Cancelar` lo libera (en el panel queda tachado).
- [ ] El link del mensaje de WhatsApp, abierto desde **otro** celular, muestra ese turno y ninguno más.
- [ ] Recargar estando en `/admin` no da 404 y la sesión sigue abierta.
- [ ] Lo mismo desde un iPhone y un Android.
- [ ] Las pruebas de seguridad, desde tu PC, en la carpeta `web`:
  ```bash
  npm run probar-seguridad
  ```
- [ ] Cambiar el link de la bio de Instagram (hoy apunta a Gamulan) por el de la página nueva.

## Probar sin tocar los datos reales

En la carpeta `web`:

```bash
npm run dev:prueba
```

Abre el sitio en modo prueba: en vez de Supabase usa una base de mentira dentro del
navegador, con las mismas migraciones y los turnos inventados de
`supabase/datos_prueba.sql` (dos meses de historia y la semana en curso). El ingreso al
panel acepta cualquier correo y contraseña, y todo vuelve a cero al recargar la página.
Este modo no existe en el sitio publicado.

## Publicar cambios después

- **Código**: cada push a `main` lo despliega Vercel solo.
- **Base**: cada cambio es un archivo nuevo en `supabase/migrations/`, con su fila en la
  tabla del Paso 2. Antes de aplicarlo se prueba en tu PC con `npm run probar-base`, y
  después se pega en el `SQL Editor`. Una migración ya aplicada no se edita: se agrega otra.
- **Orden**: cuando un cambio trae migración y código, **primero la migración y después
  el push**.

## Errores típicos

| Lo que se ve | Qué revisar |
| --- | --- |
| "Falta configurar la conexión con Supabase." | Las dos variables de Vercel, y el `Redeploy` después de cargarlas. |
| La página carga pero no muestra servicios | Que la migración se haya corrido entera y que haya servicios marcados como "se puede reservar". |
| No aparecen horarios para ningún día | Los horarios de atención en `Ajustes`, y que la fecha esté dentro de "días para adelante". |
| "Correo o contraseña incorrectos" con la contraseña bien | Que el correo esté en `administradores` (en minúsculas) y que el usuario esté confirmado. |
| `/admin` da 404 al recargar | Que `web/vercel.json` esté en el repo y que el *Root Directory* de Vercel sea `web`. |
