# Puesta en marcha

Cómo queda repartido:

| Pieza | Dónde vive |
| --- | --- |
| Base de datos, usuarios y permisos | Supabase |
| Frontend (página de turnos y panel) | Vercel |
| Mails a los clientes (`web/api/avisos.js`, con nodemailer) | Vercel, con una cuenta de Gmail |

El navegador habla directo con Supabase: lo que cada uno puede ver o cambiar lo deciden
los permisos escritos en `supabase/migrations/`. El único servidor es el de los mails: la
base anota cada aviso y `/api/avisos` lo manda.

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
| 1 | `20261209000000_inicial.sql` | Todo: configuración, servicios (Corte $15.000 · 40 min y Corte y barba $17.000 · 45 min), horarios (los mismos que tenía en Gamulan), días cerrados, turnos, gastos, administradores, avisos por mail, el cálculo de horarios libres, las funciones de la página, del panel y del servidor de mails, y los permisos. |
| 2 | `20261216000000_link_de_clave.sql` | La función con la que el servidor revisa si un mail es administrador antes de mandarle el link para elegir la contraseña. |
| 3 | `20261217000000_clave_temporal.sql` | Contraseñas temporales: quien entra con una tiene que elegir otra antes de usar el panel. |

Para cada una:

1. En el proyecto: `SQL Editor` → `New query`.
2. Abrí el archivo, copiá **todo** el contenido y pegalo.
3. `Run`. Tiene que decir *Success. No rows returned*.

Comprobación: en `Table Editor` aparecen ocho tablas (`configuracion`, `servicios`,
`horarios`, `bloqueos`, `turnos`, `movimientos`, `administradores`, `avisos`) y todas
dicen *RLS enabled*.

Cada migración se puede correr dos veces sin romper nada, pero siempre respetando el orden.
**Nunca** pegues `supabase/datos_prueba.sql` en el proyecto real: llena la agenda de
turnos inventados.

## Paso 3 - Cerrar el registro de usuarios

`Authentication` → `Sign In / Providers`:

- **Allow new users to sign up**: apagado. Nadie puede crearse una cuenta solo.
- **Confirm email**: prendido.

## Paso 4 - Dar acceso al panel

1. En el `SQL Editor`, con el correo de cada persona (en minúsculas):

   ```sql
   insert into public.administradores (correo) values ('correo.de.panky@gmail.com');
   ```

2. Esa persona entra a `/admin`, toca **¿Primera vez u olvidaste tu contraseña?**, pone su
   mail y le llega un link para elegir su contraseña. Así nadie más la sabe.
   - Si todavía no tenía usuario, el servidor se lo crea solo (ya confirmado).
   - El link sirve una vez y vence en una hora. Se puede pedir uno cada 2 minutos.
   - Necesita los mails configurados (Paso 7). Si todavía no lo están, se puede crear a
     mano: `Authentication` → `Users` → `Add user` → `Create new user`, con *Auto Confirm
     User* marcado.

**Con contraseña temporal** (en vez del link): la elegís vos y la cargás en el `SQL Editor`:

```sql
select public.dar_clave_temporal('correo.de.panky@gmail.com', 'la-temporal');
```

Si todavía no tiene usuario, primero creálo en `Authentication` → `Users` → `Add user` →
`Create new user` (con *Auto Confirm User*), con cualquier contraseña. Al entrar con la
temporal, el panel le pide elegir una nueva y no lo deja hacer nada hasta que la cambie.

Un usuario cuyo correo no figura en `administradores` no recibe el link, y aunque inicie
sesión no ve ni toca nada. Para sumar a otra persona (por ejemplo, un segundo barbero) se
repite lo mismo con su correo.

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

   Las variables de los mails van en el Paso 7.
3. Para trabajar en tu PC: copiá `web/.env.ejemplo` como `web/.env.local` y completá los
   mismos dos valores.

## Paso 6 - Dejarlo como lo quiere Panky

Desde el panel (`/admin` → `Ajustes`):

- Revisar precios y lo que dura cada servicio (arman la agenda).
- Revisar los horarios de atención de cada día.
- Cargar los días que no va a atender (feriados, vacaciones).
- En *Datos y reglas*: el WhatsApp y la dirección del local, el mail donde Panky quiere
  recibir el aviso de cada turno nuevo o cancelado, cada cuántos minutos se ofrece un turno
  (viene en 40, como tenía en Gamulan) y con cuánta anticipación mínima se puede reservar.

## Paso 7 - Mails a los clientes

Qué mails salen (todos con el botón para ver o cancelar el turno):

| Cuándo | A quién |
| --- | --- |
| Alguien saca un turno en la página | Al cliente (confirmación) y a Panky (aviso), si cargó su mail en `Ajustes`. |
| Panky anota un turno con el mail del cliente | Al cliente (confirmación). |
| Panky cambia el día, la hora o el servicio | Al cliente. |
| Panky cancela el turno | Al cliente. |
| El cliente cancela desde la página | Al cliente (constancia) y a Panky. |
| El día anterior, a las 10 de la mañana | Al cliente (recordatorio). |

Al editar o anotar un turno, Panky puede destildar *Avisarle por mail*. Borrar un turno
no avisa nada.

Los manda `web/api/avisos.js` con nodemailer desde una cuenta de Gmail (hasta unos 500
mails por día, de sobra). Conviene una cuenta solo para esto, por ejemplo
`lodepanky.turnos@gmail.com`, o la de Panky.

1. **Contraseña de aplicación** (la hace el dueño de la cuenta de Google, no se comparte
   por chat):
   - En esa cuenta de Google, activar la *Verificación en 2 pasos*.
   - myaccount.google.com/apppasswords → nombre `Lo de Panky` → `Crear`. Da 16 letras.
2. **Clave secreta de Supabase**: `Project Settings` → `API Keys` → *Secret keys* →
   `Create new secret key` (o copiar la que hay). Empieza con `sb_secret_`. Esta sí
   saltea los permisos: va **solo** en Vercel, nunca en el código ni en la página.
3. En Vercel → el proyecto → `Settings` → `Environment Variables` (*Production*):

   | Variable | Valor |
   | --- | --- |
   | `SUPABASE_CLAVE_SECRETA` | La clave secreta del punto 2. Marcala como *Sensitive*. |
   | `SMTP_USUARIO` | La cuenta de Gmail que manda los mails. |
   | `SMTP_CLAVE` | Las 16 letras de la contraseña de aplicación, sin espacios. *Sensitive*. |
   | `SITIO_URL` | Opcional: la dirección de la página (por ej. `https://lodepanky.vercel.app`). Si falta, usa la de producción de Vercel. |
   | `CRON_SECRET` | Opcional: cualquier texto largo al azar. Con esto solo Vercel puede pedir los recordatorios. |

4. `Deployments` → `...` → `Redeploy`.

Para probar: sacá un turno con tu mail. Tiene que llegar en menos de un minuto (mirá en
spam la primera vez y marcalo como "No es spam"). Si no llega: en Vercel → `Logs`, buscá
`[avisos]`. "Faltan variables de entorno" dice cuál falta; "Invalid login" es la
contraseña de aplicación.

Si un mail no sale, queda pendiente y se reintenta con la próxima acción en la página o
con el recordatorio del día siguiente, hasta 5 veces. Los que ya no tienen sentido (de
hace más de 2 días o de turnos que ya pasaron) se descartan. Se pueden ver en el
`Table Editor` → `avisos` (columna `estado` y `error`).

## Paso 8 - Comprobaciones

- [ ] La página muestra los dos servicios con sus precios y deja reservar un turno.
- [ ] Ese turno aparece en `/admin` → `Agenda`, con el cliente y su WhatsApp.
- [ ] En la página, "Tu turno confirmado" → `Cancelar` lo libera (en el panel queda tachado).
- [ ] Al reservar llega el mail de confirmación, y su botón, abierto desde **otro** celular, muestra ese turno y ninguno más.
- [ ] Si Panky cargó su mail en `Ajustes`, le llega el aviso del turno nuevo.
- [ ] Al cancelar desde la página llega la constancia; al cambiar la hora desde el panel llega el aviso del cambio.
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
| No llega el link para elegir la contraseña | Que el mail esté en `administradores`, revisar spam, y en Vercel → `Logs` buscar `[recuperar]`. Se manda uno cada 2 minutos como mucho. |
| "Este link ya se usó o venció" | Cada link sirve una vez y dura una hora: pedir otro desde `/admin`. |
| `/admin` da 404 al recargar | Que `web/vercel.json` esté en el repo y que el *Root Directory* de Vercel sea `web`. |
| No llegan los mails | Spam, y en Vercel → `Logs` buscar `[avisos]` (ver Paso 7). |
