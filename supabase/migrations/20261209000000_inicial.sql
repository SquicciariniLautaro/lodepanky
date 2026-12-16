-- 20261209000000_inicial.sql
-- Esquema completo de Lo de Panky (turnos de la barberia) en Supabase.
-- Esta migracion no se edita una vez aplicada: cualquier cambio posterior va
-- en un archivo nuevo dentro de supabase/migrations/.
-- Se puede correr dos veces sin romper nada.
--
-- COMO SE PROTEGEN LOS DATOS
-- Con Supabase el navegador habla directo con la base, asi que la seguridad
-- vive aca adentro y no en la pagina:
--   * Ninguna tabla se puede leer ni escribir desde afuera: ni el visitante
--     (rol "anon") ni el usuario con sesion (rol "authenticated") tienen
--     permiso sobre ellas. Ademas tienen RLS activado, por si alguien un dia
--     da un permiso de mas.
--   * El visitante solo puede llamar a cinco funciones: datos_publicos,
--     horarios_libres, reservar_turno, mis_turnos y cancelar_mi_turno. Ninguna
--     devuelve nombres ni telefonos de otros clientes.
--   * Todo lo del panel son funciones que empiezan preguntando es_admin().
--   * Los mails los manda el servidor de la pagina (web/api/avisos.js) con la
--     clave secreta de Supabase (rol "service_role"): es el unico que puede
--     llamar a tomar_avisos, marcar_aviso y encolar_recordatorios.
--
-- Convenciones:
--   * Plata: numeric(12,2). Nunca real ni double (redondean mal).
--   * Dias y horas del turno: date + time, en hora de Argentina (Jujuy).
--   * Estados: text con CHECK.

-- ---------------------------------------------------------------------------
-- configuracion: una sola fila (id = 1).
-- ---------------------------------------------------------------------------
create table if not exists public.configuracion (
  id                    smallint primary key,
  negocio_nombre        text not null default 'Lo de Panky',
  -- Numero de WhatsApp del local, solo digitos y con 549 adelante.
  whatsapp              text not null default '5493885197493',
  direccion             text not null default 'Alberdi 411, Perico, Jujuy',
  -- Cada cuantos minutos se ofrece un turno dentro de un horario de atencion.
  intervalo_minutos     integer not null default 40,
  -- Cuanto antes hay que reservar como minimo (para que no saquen un turno
  -- para dentro de 5 minutos).
  anticipacion_minutos  integer not null default 30,
  -- Hasta cuantos dias para adelante se puede reservar.
  dias_adelante         integer not null default 21,
  -- Un aviso que se muestra arriba en la pagina de turnos ("El jueves cerramos
  -- temprano"). Vacio = no se muestra nada.
  aviso                 text not null default '',
  -- Mail donde Panky recibe el aviso de cada turno nuevo o cancelado por el
  -- cliente. Vacio = no le llega nada.
  correo_avisos         text not null default '',
  constraint configuracion_una_fila check (id = 1),
  constraint configuracion_intervalo check (intervalo_minutos between 5 and 240),
  constraint configuracion_anticipacion check (anticipacion_minutos between 0 and 2880),
  constraint configuracion_dias check (dias_adelante between 1 and 90),
  constraint configuracion_textos check (
    char_length(negocio_nombre) between 1 and 60
    and whatsapp ~ '^[0-9]{8,15}$'
    and char_length(direccion) <= 120
    and char_length(aviso) <= 300
  ),
  constraint configuracion_correo check (
    correo_avisos = '' or (char_length(correo_avisos) <= 120 and correo_avisos ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')
  )
);

insert into public.configuracion (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- servicios: lo que se puede reservar, con su precio y lo que tarda.
-- ---------------------------------------------------------------------------
create table if not exists public.servicios (
  id                bigint generated always as identity primary key,
  nombre            text not null,
  descripcion       text not null default '',
  precio_ars        numeric(12,2) not null,
  duracion_minutos  integer not null,
  -- false = no aparece en la pagina de turnos (pero queda en el historial).
  activo            boolean not null default true,
  orden             integer not null default 0,
  constraint servicios_nombre check (char_length(btrim(nombre)) between 1 and 60),
  constraint servicios_descripcion check (char_length(descripcion) <= 160),
  constraint servicios_precio check (precio_ars >= 0),
  constraint servicios_duracion check (duracion_minutos between 5 and 480)
);

-- Los dos servicios que tenia en su agenda anterior. Solo si la tabla esta vacia.
insert into public.servicios (nombre, descripcion, precio_ars, duracion_minutos, orden)
select nombre, descripcion, precio, duracion, orden
  from (values
    ('Corte', 'Corte a máquina y tijera, con terminación y peinado.', 15000, 40, 1),
    ('Corte y barba', 'Corte completo más perfilado y arreglo de barba.', 17000, 45, 2)
  ) as inicial (nombre, descripcion, precio, duracion, orden)
 where not exists (select 1 from public.servicios);

-- ---------------------------------------------------------------------------
-- horarios: los horarios de atencion de cada dia de la semana. Un dia puede
-- tener varias franjas (manana y tarde). Un dia sin franjas esta cerrado.
-- dia_semana: 0 = domingo, 1 = lunes ... 6 = sabado (como Postgres).
-- ---------------------------------------------------------------------------
create table if not exists public.horarios (
  id          bigint generated always as identity primary key,
  dia_semana  smallint not null,
  desde       time not null,
  hasta       time not null,
  constraint horarios_dia check (dia_semana between 0 and 6),
  constraint horarios_orden check (hasta > desde)
);

-- Los horarios que tenia en su agenda anterior. Solo si la tabla esta vacia.
insert into public.horarios (dia_semana, desde, hasta)
select dia, desde::time, hasta::time
  from (values
    (1, '17:30', '21:30'),
    (2, '10:00', '13:30'), (2, '17:00', '22:30'),
    (3, '10:00', '13:30'), (3, '17:00', '22:30'),
    (4, '10:00', '13:30'), (4, '17:00', '22:30'),
    (5, '10:00', '13:30'), (5, '17:00', '22:30'),
    (6, '10:00', '13:30'), (6, '17:00', '22:30')
  ) as inicial (dia, desde, hasta)
 where not exists (select 1 from public.horarios);

-- ---------------------------------------------------------------------------
-- bloqueos: dias o ratos en que no se atiende (vacaciones, un tramite, un
-- feriado). Sin "desde" ni "hasta" = el dia entero.
-- ---------------------------------------------------------------------------
create table if not exists public.bloqueos (
  id      bigint generated always as identity primary key,
  fecha   date not null,
  desde   time,
  hasta   time,
  motivo  text not null default '',
  constraint bloqueos_rango check (
    (desde is null and hasta is null) or (desde is not null and hasta is not null and hasta > desde)
  ),
  constraint bloqueos_motivo check (char_length(motivo) <= 120)
);
create index if not exists bloqueos_fecha on public.bloqueos (fecha);

-- ---------------------------------------------------------------------------
-- turnos: cada reserva. El nombre del servicio, el precio y lo que dura se
-- copian al reservar: si despues cambia el precio, los turnos viejos y las
-- cuentas del mes no cambian.
--
-- Estados:
--   reservado  el turno esta en pie. Cuando su hora ya paso, cuenta como
--              atendido y suma a lo facturado (Panky no tiene que marcar nada).
--   ausente    el cliente no vino. No suma.
--   cancelado  lo cancelo el cliente o el local. No suma y libera el horario.
-- ---------------------------------------------------------------------------
create table if not exists public.turnos (
  id                bigint generated always as identity primary key,
  fecha             date not null,
  hora              time not null,
  duracion_minutos  integer not null,
  servicio_id       bigint references public.servicios (id) on delete set null,
  servicio          text not null,
  precio_ars        numeric(12,2) not null,
  cliente           text not null,
  telefono          text not null default '',
  -- Mail del cliente, para mandarle la confirmacion, los cambios y el
  -- recordatorio. Vacio = no se le manda nada.
  correo            text not null default '',
  nota              text not null default '',
  -- web = lo saco el cliente desde la pagina; panel = lo anoto Panky.
  origen            text not null default 'web',
  estado            text not null default 'reservado',
  cancelado_por     text,
  medio_pago        text not null default 'efectivo',
  -- Codigo secreto que recibe el cliente para ver o cancelar su turno.
  codigo            uuid not null default gen_random_uuid() unique,
  creado            timestamptz not null default now(),
  constraint turnos_duracion check (duracion_minutos between 5 and 480),
  constraint turnos_precio check (precio_ars >= 0),
  constraint turnos_textos check (
    char_length(btrim(servicio)) between 1 and 60
    and char_length(btrim(cliente)) between 1 and 80
    and telefono ~ '^[0-9]{0,15}$'
    and char_length(nota) <= 300
  ),
  constraint turnos_correo check (
    correo = '' or (char_length(correo) <= 120 and correo ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')
  ),
  constraint turnos_origen check (origen in ('web', 'panel')),
  constraint turnos_estado check (estado in ('reservado', 'ausente', 'cancelado')),
  constraint turnos_cancelado_por check (cancelado_por is null or cancelado_por in ('cliente', 'local')),
  constraint turnos_medio_pago check (medio_pago in ('efectivo', 'transferencia', 'otro'))
);
create index if not exists turnos_fecha_hora on public.turnos (fecha, hora);
create index if not exists turnos_telefono on public.turnos (telefono);

-- ---------------------------------------------------------------------------
-- movimientos: la plata que entra o sale aparte de los turnos (alquiler,
-- productos, luz, una venta de cera...). Con esto se arma la ganancia del mes.
-- ---------------------------------------------------------------------------
create table if not exists public.movimientos (
  id          bigint generated always as identity primary key,
  fecha       date not null,
  tipo        text not null,
  categoria   text not null,
  detalle     text not null default '',
  monto_ars   numeric(12,2) not null,
  medio_pago  text not null default 'efectivo',
  creado      timestamptz not null default now(),
  constraint movimientos_tipo check (tipo in ('ingreso', 'gasto')),
  constraint movimientos_textos check (
    char_length(btrim(categoria)) between 1 and 40 and char_length(detalle) <= 160
  ),
  constraint movimientos_monto check (monto_ars > 0),
  constraint movimientos_medio_pago check (medio_pago in ('efectivo', 'transferencia', 'otro'))
);
create index if not exists movimientos_fecha on public.movimientos (fecha);

-- ---------------------------------------------------------------------------
-- avisos: los mails por mandar. Las funciones de la base anotan aca cada aviso
-- (turno reservado, cambiado, cancelado, recordatorio) en la misma operacion
-- que cambia el turno, asi no se pierde ninguno. Despues el servidor de la
-- pagina (web/api/avisos.js) los toma y los manda con nodemailer.
-- "datos" es una foto del turno al momento del aviso.
--
-- Tipos (los "local_" van al mail de Panky, el resto al del cliente):
--   reserva            turno confirmado (lo saco el cliente o lo anoto Panky)
--   cambio             Panky le cambio el dia, la hora o el servicio
--   cancelado_local    Panky le cancelo el turno
--   cancelado_cliente  el cliente cancelo (le llega la constancia)
--   recordatorio       el dia anterior
--   local_nuevo        aviso a Panky: alguien saco un turno en la pagina
--   local_cancelado    aviso a Panky: un cliente cancelo
-- ---------------------------------------------------------------------------
create table if not exists public.avisos (
  id        bigint generated always as identity primary key,
  tipo      text not null,
  turno_id  bigint references public.turnos (id) on delete set null,
  para      text not null,
  datos     jsonb not null,
  -- pendiente -> enviado; fallido = no salio despues de 5 intentos;
  -- vencido = ya no tenia sentido mandarlo (el turno paso o se cancelo).
  estado    text not null default 'pendiente',
  intentos  integer not null default 0,
  -- Cuando lo tomo el servidor para mandarlo (para que dos no manden el mismo).
  tomado    timestamptz,
  enviado   timestamptz,
  error     text,
  creado    timestamptz not null default now(),
  constraint avisos_tipo check (tipo in (
    'reserva', 'cambio', 'cancelado_local', 'cancelado_cliente', 'recordatorio', 'local_nuevo', 'local_cancelado'
  )),
  constraint avisos_estado check (estado in ('pendiente', 'enviado', 'fallido', 'vencido'))
);
create index if not exists avisos_pendientes on public.avisos (id) where estado = 'pendiente';
-- Un solo recordatorio por turno.
create unique index if not exists avisos_un_recordatorio on public.avisos (turno_id) where tipo = 'recordatorio';

-- ---------------------------------------------------------------------------
-- administradores: correos que pueden usar el panel. Se cargan a mano desde
-- el SQL Editor de Supabase (ver DESPLIEGUE.md).
-- ---------------------------------------------------------------------------
create table if not exists public.administradores (
  correo text primary key,
  constraint administradores_minusculas check (correo = lower(correo))
);

-- ===========================================================================
-- Permisos sobre las tablas: nadie de afuera las toca directo.
-- (Supabase le da permisos a anon y authenticated sobre todo lo que se crea
-- en "public"; aca se los sacamos explicitamente.)
-- ===========================================================================
revoke all on table
  public.configuracion, public.servicios, public.horarios, public.bloqueos,
  public.turnos, public.movimientos, public.administradores, public.avisos
  from public, anon, authenticated;

alter table public.configuracion   enable row level security;
alter table public.servicios       enable row level security;
alter table public.horarios        enable row level security;
alter table public.bloqueos        enable row level security;
alter table public.turnos          enable row level security;
alter table public.movimientos     enable row level security;
alter table public.administradores enable row level security;
alter table public.avisos          enable row level security;

-- ===========================================================================
-- Funciones de apoyo
-- ===========================================================================

-- es_admin(): true si quien llama tiene sesion, su correo esta confirmado y
-- figura en "administradores". "security definer" la hace correr con los
-- permisos de su dueno, porque quien llama no puede leer esas tablas.
create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from auth.users usuario
      join public.administradores administrador on administrador.correo = lower(usuario.email)
     where usuario.id = auth.uid()
       and usuario.email_confirmed_at is not null
  )
$$;

-- Corta cualquier funcion del panel si quien llama no es administrador.
create or replace function public.exigir_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
end
$$;

-- La fecha y hora de ahora en Jujuy (el servidor de Supabase esta en UTC).
create or replace function public.ahora_local()
returns timestamp
language sql
stable
set search_path = ''
as $$
  select now() at time zone 'America/Argentina/Jujuy'
$$;

-- Una hora del dia pasada a minutos desde la medianoche (10:30 -> 630).
create or replace function public.minutos(p_hora time)
returns integer
language sql
immutable
set search_path = ''
as $$
  select (extract(hour from p_hora) * 60 + extract(minute from p_hora))::integer
$$;

-- "HH:MM" de una hora.
create or replace function public.hhmm(p_hora time)
returns text
language sql
immutable
set search_path = ''
as $$
  select left(p_hora::text, 5)
$$;

-- Deja solo los numeros de un telefono.
create or replace function public.solo_digitos(p_texto text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(coalesce(p_texto, ''), '[^0-9]', '', 'g')
$$;

-- Los horarios en que se puede empezar un turno de "p_duracion" minutos el dia
-- "p_fecha". Es el corazon de la agenda; lo usan la pagina publica y el panel.
--
-- Como se arma:
--   1. Se toman las franjas de atencion de ese dia de la semana (si el dia no
--      esta bloqueado entero).
--   2. Candidatos: cada "intervalo" minutos desde que abre la franja, y ademas
--      la hora en que termina cada turno ya tomado (asi, despues de un "Corte
--      y barba" de 45 minutos se puede ofrecer el horario justo siguiente, sin
--      dejar un hueco muerto).
--   3. Se descartan los que no entran antes de que cierre la franja, los que
--      pisan otro turno o un bloqueo, y los que ya pasaron (o estan dentro de
--      la anticipacion minima).
-- "p_ignorar" deja afuera un turno (para mover un turno sin chocar consigo mismo).
create or replace function public.horas_libres_internas(p_fecha date, p_duracion integer, p_ignorar bigint default null)
returns table (hora time)
language sql
stable
security definer
set search_path = ''
as $$
  with conf as (
    select intervalo_minutos as paso, anticipacion_minutos as anticipo
      from public.configuracion
     where id = 1
  ),
  ocupado as (
    select public.minutos(turno.hora) as ini, public.minutos(turno.hora) + turno.duracion_minutos as fin
      from public.turnos turno
     where turno.fecha = p_fecha
       and turno.estado = 'reservado'
       and turno.id is distinct from p_ignorar
    union all
    select public.minutos(bloqueo.desde), public.minutos(bloqueo.hasta)
      from public.bloqueos bloqueo
     where bloqueo.fecha = p_fecha
       and bloqueo.desde is not null
  ),
  franjas as (
    select public.minutos(horario.desde) as ini, public.minutos(horario.hasta) as fin
      from public.horarios horario
     where horario.dia_semana = extract(dow from p_fecha)::integer
       and not exists (
         select 1 from public.bloqueos bloqueo where bloqueo.fecha = p_fecha and bloqueo.desde is null
       )
  ),
  candidatos as (
    select franja.fin as cierre, candidato.minuto
      from franjas franja
     cross join conf
     cross join lateral (
       select generate_series(franja.ini, franja.fin, conf.paso) as minuto
       union
       select hueco.fin from ocupado hueco where hueco.fin between franja.ini and franja.fin
     ) candidato
  )
  select distinct make_time(candidato.minuto / 60, candidato.minuto % 60, 0)
    from candidatos candidato
   cross join conf
   where p_duracion > 0
     and candidato.minuto + p_duracion <= candidato.cierre
     and p_fecha + make_interval(mins => candidato.minuto)
         >= public.ahora_local() + make_interval(mins => conf.anticipo)
     and not exists (
       select 1
         from ocupado otro
        where otro.ini < candidato.minuto + p_duracion
          and otro.fin > candidato.minuto
     )
   order by 1
$$;

-- Bloquea la agenda de un dia mientras dura la transaccion. Dos personas que
-- reservan el mismo horario al mismo tiempo quedan una detras de la otra: la
-- segunda ve que ya esta tomado.
create or replace function public.bloquear_dia(p_fecha date)
returns void
language sql
volatile
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtext('turnos'), (p_fecha - date '2000-01-01'))
$$;

-- Un turno como lo ve el panel.
create or replace function public.turno_json(p_turno public.turnos)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_turno.id,
    'fecha', p_turno.fecha::text,
    'hora', public.hhmm(p_turno.hora),
    'duracion', p_turno.duracion_minutos,
    'servicio_id', p_turno.servicio_id,
    'servicio', p_turno.servicio,
    'precio', p_turno.precio_ars,
    'cliente', p_turno.cliente,
    'telefono', p_turno.telefono,
    'correo', p_turno.correo,
    'nota', p_turno.nota,
    'origen', p_turno.origen,
    'estado', p_turno.estado,
    'cancelado_por', p_turno.cancelado_por,
    'medio_pago', p_turno.medio_pago,
    'creado', p_turno.creado,
    -- Para que Panky le pueda mandar al cliente el link de su turno.
    'codigo', p_turno.codigo
  )
$$;

-- Un mail escrito por alguien, limpio: sin espacios y en minusculas.
-- Devuelve '' si esta vacio y null si no parece un mail.
create or replace function public.limpiar_correo(p_texto text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when btrim(coalesce(p_texto, '')) = '' then ''
    when lower(btrim(p_texto)) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(btrim(p_texto)) <= 120
      then lower(btrim(p_texto))
  end
$$;

-- Anota un mail para mandar sobre un turno (ver la tabla "avisos"). No anota
-- nada si no hay a quien mandarlo o si el turno ya paso.
-- p_antes: para los cambios, como estaba el turno antes ({fecha, hora, servicio}).
create or replace function public.encolar_aviso(p_tipo text, p_turno public.turnos, p_antes jsonb default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_conf public.configuracion;
  v_para text;
begin
  select * into v_conf from public.configuracion where id = 1;
  v_para := case when p_tipo like 'local\_%' then v_conf.correo_avisos else p_turno.correo end;
  if coalesce(v_para, '') = '' or p_turno.fecha + p_turno.hora <= public.ahora_local() then
    return;
  end if;

  insert into public.avisos (tipo, turno_id, para, datos)
  values (p_tipo, p_turno.id, v_para, jsonb_build_object(
    'codigo', p_turno.codigo,
    'fecha', p_turno.fecha::text,
    'hora', public.hhmm(p_turno.hora),
    'duracion', p_turno.duracion_minutos,
    'servicio', p_turno.servicio,
    'precio', p_turno.precio_ars,
    'cliente', p_turno.cliente,
    'telefono', p_turno.telefono,
    'correo', p_turno.correo,
    'antes', p_antes,
    'negocio', jsonb_build_object(
      'nombre', v_conf.negocio_nombre,
      'direccion', v_conf.direccion,
      'whatsapp', v_conf.whatsapp
    )
  ))
  -- El unico choque posible es un segundo recordatorio del mismo turno.
  on conflict do nothing;
end
$$;

-- ===========================================================================
-- Funciones publicas (las puede llamar cualquiera, sin sesion)
-- ===========================================================================

-- Todo lo que la pagina de turnos necesita para arrancar. Nada privado.
create or replace function public.datos_publicos()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'negocio', jsonb_build_object(
      'nombre', conf.negocio_nombre,
      'whatsapp', conf.whatsapp,
      'direccion', conf.direccion,
      'aviso', conf.aviso,
      'dias_adelante', conf.dias_adelante
    ),
    'servicios', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', servicio.id,
               'nombre', servicio.nombre,
               'descripcion', servicio.descripcion,
               'precio', servicio.precio_ars,
               'duracion', servicio.duracion_minutos
             ) order by servicio.orden, servicio.id)
        from public.servicios servicio
       where servicio.activo
    ), '[]'::jsonb),
    'horarios', coalesce((
      select jsonb_agg(jsonb_build_object(
               'dia', horario.dia_semana,
               'desde', public.hhmm(horario.desde),
               'hasta', public.hhmm(horario.hasta)
             ) order by horario.dia_semana, horario.desde)
        from public.horarios horario
    ), '[]'::jsonb),
    -- Dias cerrados enteros dentro del rango reservable.
    'cerrados', coalesce((
      select jsonb_agg(distinct bloqueo.fecha::text)
        from public.bloqueos bloqueo
       where bloqueo.desde is null
         and bloqueo.fecha between public.ahora_local()::date
                               and public.ahora_local()::date + conf.dias_adelante
    ), '[]'::jsonb),
    'hoy', public.ahora_local()::date::text
  )
  from public.configuracion conf
  where conf.id = 1
$$;

-- Los horarios libres de un dia para un servicio: ["10:00", "10:40", ...].
create or replace function public.horarios_libres(p_servicio bigint, p_fecha date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_duracion integer;
  v_hoy date := public.ahora_local()::date;
  v_dias integer;
begin
  select duracion_minutos into v_duracion from public.servicios where id = p_servicio and activo;
  select dias_adelante into v_dias from public.configuracion where id = 1;
  if v_duracion is null or p_fecha is null or p_fecha < v_hoy or p_fecha > v_hoy + v_dias then
    return '[]'::jsonb;
  end if;
  return coalesce(
    (select jsonb_agg(public.hhmm(libre.hora) order by libre.hora)
       from public.horas_libres_internas(p_fecha, v_duracion) libre),
    '[]'::jsonb
  );
end
$$;

-- Reserva un turno desde la pagina. Devuelve el turno con su codigo secreto.
create or replace function public.reservar_turno(
  p_servicio bigint,
  p_fecha date,
  p_hora text,
  p_nombre text,
  p_telefono text,
  p_correo text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_servicio public.servicios;
  v_hoy date := public.ahora_local()::date;
  v_dias integer;
  v_hora time;
  v_nombre text := btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g'));
  v_telefono text := public.solo_digitos(p_telefono);
  v_correo text := public.limpiar_correo(p_correo);
  v_turno public.turnos;
begin
  select * into v_servicio from public.servicios where id = p_servicio and activo;
  if v_servicio.id is null then
    raise exception 'Ese servicio ya no está disponible. Recargá la página.';
  end if;

  if char_length(v_nombre) < 2 or char_length(v_nombre) > 80 then
    raise exception 'Escribí tu nombre.';
  end if;
  if char_length(v_telefono) < 8 or char_length(v_telefono) > 15 then
    raise exception 'Revisá tu número de WhatsApp: tiene que tener el código de área.';
  end if;
  if coalesce(v_correo, '') = '' then
    raise exception 'Revisá tu mail: ahí te llega la confirmación del turno.';
  end if;

  if p_hora !~ '^[0-2][0-9]:[0-5][0-9]$' then
    raise exception 'Elegí un horario.';
  end if;
  v_hora := p_hora::time;

  select dias_adelante into v_dias from public.configuracion where id = 1;
  if p_fecha is null or p_fecha < v_hoy or p_fecha > v_hoy + v_dias then
    raise exception 'Esa fecha no está disponible.';
  end if;

  perform public.bloquear_dia(p_fecha);

  -- Un mismo numero (o mail) no puede acaparar la agenda.
  if (select count(*)
        from public.turnos turno
       where (turno.telefono = v_telefono or turno.correo = v_correo)
         and turno.estado = 'reservado'
         and turno.fecha + turno.hora > public.ahora_local()) >= 2 then
    raise exception 'Ya tenés 2 turnos reservados. Si necesitás otro, escribinos por WhatsApp.';
  end if;

  if not exists (
    select 1 from public.horas_libres_internas(p_fecha, v_servicio.duracion_minutos) libre where libre.hora = v_hora
  ) then
    raise exception 'Ese horario se acaba de ocupar. Elegí otro.';
  end if;

  insert into public.turnos (fecha, hora, duracion_minutos, servicio_id, servicio, precio_ars, cliente, telefono,
                             correo, origen)
  values (p_fecha, v_hora, v_servicio.duracion_minutos, v_servicio.id, v_servicio.nombre, v_servicio.precio_ars,
          v_nombre, v_telefono, v_correo, 'web')
  returning * into v_turno;

  perform public.encolar_aviso('reserva', v_turno);
  perform public.encolar_aviso('local_nuevo', v_turno);

  return jsonb_build_object(
    'codigo', v_turno.codigo,
    'fecha', v_turno.fecha::text,
    'hora', public.hhmm(v_turno.hora),
    'servicio', v_turno.servicio,
    'precio', v_turno.precio_ars,
    'duracion', v_turno.duracion_minutos,
    'cliente', v_turno.cliente,
    'correo', v_turno.correo,
    'estado', v_turno.estado
  );
end
$$;

-- Los turnos de quien tiene los codigos: los guarda su navegador al reservar, y
-- tambien viajan en el link personal de cada turno (/#turno=CODIGO).
-- Sin el codigo no se puede ver nada: es un numero al azar imposible de adivinar.
create or replace function public.mis_turnos(p_codigos uuid[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'codigo', turno.codigo,
           'fecha', turno.fecha::text,
           'hora', public.hhmm(turno.hora),
           'servicio', turno.servicio,
           'precio', turno.precio_ars,
           'duracion', turno.duracion_minutos,
           'cliente', turno.cliente,
           'estado', turno.estado,
           'cancelado_por', turno.cancelado_por,
           'pasado', turno.fecha + turno.hora <= public.ahora_local()
         ) order by turno.fecha, turno.hora), '[]'::jsonb)
    from public.turnos turno
   where turno.codigo = any ((coalesce(p_codigos, '{}'::uuid[]))[1:10])
$$;

-- El cliente cancela su propio turno con su codigo.
create or replace function public.cancelar_mi_turno(p_codigo uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_turno public.turnos;
begin
  select * into v_turno from public.turnos where codigo = p_codigo for update;
  if v_turno.id is null then
    raise exception 'No encontramos ese turno.';
  end if;
  if v_turno.estado <> 'reservado' then
    raise exception 'Ese turno ya estaba cancelado.';
  end if;
  if v_turno.fecha + v_turno.hora <= public.ahora_local() then
    raise exception 'Ese turno ya pasó.';
  end if;
  update public.turnos set estado = 'cancelado', cancelado_por = 'cliente' where id = v_turno.id
  returning * into v_turno;

  perform public.encolar_aviso('cancelado_cliente', v_turno);
  perform public.encolar_aviso('local_cancelado', v_turno);
end
$$;

-- ===========================================================================
-- Funciones del panel (solo administradores)
-- ===========================================================================

-- La agenda entre dos fechas, con todo lo necesario para armarla.
create or replace function public.agenda_datos(p_desde date, p_hasta date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  if p_hasta < p_desde or p_hasta - p_desde > 62 then
    raise exception 'Rango de fechas inválido.';
  end if;

  return jsonb_build_object(
    'turnos', coalesce((
      select jsonb_agg(public.turno_json(turno) order by turno.fecha, turno.hora, turno.id)
        from public.turnos turno
       where turno.fecha between p_desde and p_hasta
    ), '[]'::jsonb),
    'bloqueos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', bloqueo.id,
               'fecha', bloqueo.fecha::text,
               'desde', public.hhmm(bloqueo.desde),
               'hasta', public.hhmm(bloqueo.hasta),
               'motivo', bloqueo.motivo
             ) order by bloqueo.fecha, bloqueo.desde nulls first)
        from public.bloqueos bloqueo
       where bloqueo.fecha between p_desde and p_hasta
    ), '[]'::jsonb),
    'ahora', to_char(public.ahora_local(), 'YYYY-MM-DD"T"HH24:MI')
  );
end
$$;

-- Ajustes del panel: configuracion, servicios, horarios y proximos dias cerrados.
create or replace function public.ajustes_datos()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  return jsonb_build_object(
    'configuracion', (
      select jsonb_build_object(
               'negocio_nombre', conf.negocio_nombre,
               'whatsapp', conf.whatsapp,
               'direccion', conf.direccion,
               'intervalo_minutos', conf.intervalo_minutos,
               'anticipacion_minutos', conf.anticipacion_minutos,
               'dias_adelante', conf.dias_adelante,
               'aviso', conf.aviso,
               'correo_avisos', conf.correo_avisos
             )
        from public.configuracion conf
       where conf.id = 1
    ),
    'servicios', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', servicio.id,
               'nombre', servicio.nombre,
               'descripcion', servicio.descripcion,
               'precio', servicio.precio_ars,
               'duracion', servicio.duracion_minutos,
               'activo', servicio.activo,
               'orden', servicio.orden
             ) order by servicio.orden, servicio.id)
        from public.servicios servicio
    ), '[]'::jsonb),
    'horarios', coalesce((
      select jsonb_agg(jsonb_build_object(
               'dia', horario.dia_semana,
               'desde', public.hhmm(horario.desde),
               'hasta', public.hhmm(horario.hasta)
             ) order by horario.dia_semana, horario.desde)
        from public.horarios horario
    ), '[]'::jsonb),
    'bloqueos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', bloqueo.id,
               'fecha', bloqueo.fecha::text,
               'desde', public.hhmm(bloqueo.desde),
               'hasta', public.hhmm(bloqueo.hasta),
               'motivo', bloqueo.motivo
             ) order by bloqueo.fecha, bloqueo.desde nulls first)
        from public.bloqueos bloqueo
       where bloqueo.fecha >= public.ahora_local()::date
    ), '[]'::jsonb),
    'hoy', public.ahora_local()::date::text
  );
end
$$;

-- Horarios libres para el formulario de turno del panel.
create or replace function public.horas_libres_panel(p_fecha date, p_duracion integer, p_ignorar bigint default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  return coalesce(
    (select jsonb_agg(public.hhmm(libre.hora) order by libre.hora)
       from public.horas_libres_internas(p_fecha, p_duracion, p_ignorar) libre),
    '[]'::jsonb
  );
end
$$;

-- Decide que mail le toca al cliente cuando Panky cambia un turno.
create or replace function public.avisar_cambio_de_turno(p_antes public.turnos, p_despues public.turnos)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_antes.estado = 'reservado' and p_despues.estado = 'cancelado' then
    perform public.encolar_aviso('cancelado_local', p_despues);
  elsif p_despues.estado <> 'reservado' then
    return;
  elsif p_antes.estado = 'cancelado' or p_antes.correo is distinct from p_despues.correo then
    -- Volvio a estar en pie, o recien ahora tiene mail: se le manda la confirmacion.
    perform public.encolar_aviso('reserva', p_despues);
  elsif (p_antes.fecha, p_antes.hora, p_antes.servicio) is distinct from (p_despues.fecha, p_despues.hora, p_despues.servicio) then
    perform public.encolar_aviso('cambio', p_despues, jsonb_build_object(
      'fecha', p_antes.fecha::text,
      'hora', public.hhmm(p_antes.hora),
      'servicio', p_antes.servicio
    ));
  end if;
end
$$;

-- Crea (p_id null) o edita un turno desde el panel.
-- p_datos: fecha, hora, servicio_id, duracion, precio, cliente, telefono,
-- correo, nota, medio_pago, estado, "forzar" (true = guardarlo aunque pise
-- otro turno) y "avisar" (false = no mandarle mail al cliente; por defecto si).
create or replace function public.guardar_turno(p_id bigint, p_datos jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_fecha date;
  v_hora time;
  v_duracion integer;
  v_servicio public.servicios;
  v_nombre_servicio text;
  v_precio numeric(12,2);
  v_estado text := coalesce(nullif(p_datos ->> 'estado', ''), 'reservado');
  v_choque record;
  v_turno public.turnos;
  v_antes public.turnos;
  v_correo text := public.limpiar_correo(p_datos ->> 'correo');
  v_avisar boolean := coalesce((p_datos ->> 'avisar')::boolean, true);
begin
  perform public.exigir_admin();

  if coalesce(p_datos ->> 'fecha', '') !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'Elegí el día.';
  end if;
  if coalesce(p_datos ->> 'hora', '') !~ '^[0-2][0-9]:[0-5][0-9]$' then
    raise exception 'Elegí la hora.';
  end if;
  v_fecha := (p_datos ->> 'fecha')::date;
  v_hora := (p_datos ->> 'hora')::time;

  if nullif(p_datos ->> 'servicio_id', '') is not null then
    select * into v_servicio from public.servicios where id = (p_datos ->> 'servicio_id')::bigint;
  end if;

  v_nombre_servicio := coalesce(nullif(btrim(p_datos ->> 'servicio'), ''), v_servicio.nombre);
  v_duracion := coalesce(nullif(p_datos ->> 'duracion', '')::integer, v_servicio.duracion_minutos);
  v_precio := coalesce(nullif(p_datos ->> 'precio', '')::numeric, v_servicio.precio_ars);

  if v_nombre_servicio is null then
    raise exception 'Elegí el servicio.';
  end if;
  if v_duracion is null or v_duracion < 5 or v_duracion > 480 then
    raise exception 'La duración tiene que estar entre 5 y 480 minutos.';
  end if;
  if public.minutos(v_hora) + v_duracion > 24 * 60 then
    raise exception 'El turno termina pasada la medianoche.';
  end if;
  if v_precio is null or v_precio < 0 then
    raise exception 'Revisá el precio.';
  end if;
  if char_length(btrim(coalesce(p_datos ->> 'cliente', ''))) = 0 then
    raise exception 'Escribí el nombre del cliente.';
  end if;
  if v_correo is null then
    raise exception 'Revisá el mail del cliente.';
  end if;

  perform public.bloquear_dia(v_fecha);

  if v_estado = 'reservado' and coalesce((p_datos ->> 'forzar')::boolean, false) is false then
    select turno.cliente, turno.hora into v_choque
      from public.turnos turno
     where turno.fecha = v_fecha
       and turno.estado = 'reservado'
       and turno.id is distinct from p_id
       and public.minutos(turno.hora) < public.minutos(v_hora) + v_duracion
       and public.minutos(turno.hora) + turno.duracion_minutos > public.minutos(v_hora)
     order by turno.hora
     limit 1;
    if found then
      raise exception 'Se superpone con el turno de % (% hs).', v_choque.cliente, public.hhmm(v_choque.hora);
    end if;
  end if;

  if p_id is null then
    insert into public.turnos (fecha, hora, duracion_minutos, servicio_id, servicio, precio_ars, cliente,
                               telefono, correo, nota, origen, estado, cancelado_por, medio_pago)
    values (v_fecha, v_hora, v_duracion, v_servicio.id, btrim(v_nombre_servicio), v_precio,
            btrim(p_datos ->> 'cliente'), public.solo_digitos(p_datos ->> 'telefono'), v_correo,
            coalesce(btrim(p_datos ->> 'nota'), ''), 'panel', v_estado,
            case when v_estado = 'cancelado' then 'local' end,
            coalesce(nullif(p_datos ->> 'medio_pago', ''), 'efectivo'))
    returning * into v_turno;

    if v_avisar and v_turno.estado = 'reservado' then
      perform public.encolar_aviso('reserva', v_turno);
    end if;
  else
    select * into v_antes from public.turnos where id = p_id for update;
    if v_antes.id is null then
      raise exception 'Ese turno ya no existe.';
    end if;

    update public.turnos
       set fecha = v_fecha,
           hora = v_hora,
           duracion_minutos = v_duracion,
           servicio_id = v_servicio.id,
           servicio = btrim(v_nombre_servicio),
           precio_ars = v_precio,
           cliente = btrim(p_datos ->> 'cliente'),
           telefono = public.solo_digitos(p_datos ->> 'telefono'),
           correo = v_correo,
           nota = coalesce(btrim(p_datos ->> 'nota'), ''),
           estado = v_estado,
           cancelado_por = case when v_estado = 'cancelado' then coalesce(cancelado_por, 'local') end,
           medio_pago = coalesce(nullif(p_datos ->> 'medio_pago', ''), medio_pago)
     where id = p_id
    returning * into v_turno;

    -- Si cambio el dia o la hora, el recordatorio se vuelve a mandar para la nueva fecha.
    if (v_turno.fecha, v_turno.hora) is distinct from (v_antes.fecha, v_antes.hora) then
      delete from public.avisos where turno_id = v_turno.id and tipo = 'recordatorio';
    end if;

    if v_avisar then
      perform public.avisar_cambio_de_turno(v_antes, v_turno);
    end if;
  end if;

  return public.turno_json(v_turno);
end
$$;

-- Cambia el estado de un turno: reservado, ausente o cancelado.
create or replace function public.cambiar_estado_turno(p_id bigint, p_estado text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_turno public.turnos;
  v_nuevo public.turnos;
begin
  perform public.exigir_admin();
  if p_estado not in ('reservado', 'ausente', 'cancelado') then
    raise exception 'Estado inválido.';
  end if;
  select * into v_turno from public.turnos where id = p_id;
  if v_turno.id is null then
    raise exception 'Ese turno ya no existe.';
  end if;

  -- Volver a "reservado" un turno cancelado no puede pisar a otro que tomo su lugar.
  if p_estado = 'reservado' and v_turno.estado = 'cancelado' then
    perform public.bloquear_dia(v_turno.fecha);
    if exists (
      select 1 from public.turnos otro
       where otro.fecha = v_turno.fecha and otro.estado = 'reservado' and otro.id <> v_turno.id
         and public.minutos(otro.hora) < public.minutos(v_turno.hora) + v_turno.duracion_minutos
         and public.minutos(otro.hora) + otro.duracion_minutos > public.minutos(v_turno.hora)
    ) then
      raise exception 'Ese horario ya lo tomó otro turno. Editalo para moverlo.';
    end if;
  end if;

  update public.turnos
     set estado = p_estado,
         cancelado_por = case when p_estado = 'cancelado' then 'local' end
   where id = p_id
  returning * into v_nuevo;

  perform public.avisar_cambio_de_turno(v_turno, v_nuevo);
end
$$;

create or replace function public.eliminar_turno(p_id bigint)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  delete from public.turnos where id = p_id;
end
$$;

-- Crea o edita un servicio. p_datos: nombre, descripcion, precio, duracion, activo, orden.
create or replace function public.guardar_servicio(p_id bigint, p_datos jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  if char_length(btrim(coalesce(p_datos ->> 'nombre', ''))) = 0 then
    raise exception 'Escribí el nombre del servicio.';
  end if;
  if nullif(p_datos ->> 'precio', '') is null or (p_datos ->> 'precio')::numeric < 0 then
    raise exception 'Revisá el precio.';
  end if;
  if nullif(p_datos ->> 'duracion', '') is null
     or (p_datos ->> 'duracion')::integer not between 5 and 480 then
    raise exception 'La duración tiene que estar entre 5 y 480 minutos.';
  end if;

  if p_id is null then
    insert into public.servicios (nombre, descripcion, precio_ars, duracion_minutos, activo, orden)
    values (btrim(p_datos ->> 'nombre'), coalesce(btrim(p_datos ->> 'descripcion'), ''),
            (p_datos ->> 'precio')::numeric, (p_datos ->> 'duracion')::integer,
            coalesce((p_datos ->> 'activo')::boolean, true),
            coalesce(nullif(p_datos ->> 'orden', '')::integer,
                     (select coalesce(max(orden), 0) + 1 from public.servicios)));
  else
    update public.servicios
       set nombre = btrim(p_datos ->> 'nombre'),
           descripcion = coalesce(btrim(p_datos ->> 'descripcion'), ''),
           precio_ars = (p_datos ->> 'precio')::numeric,
           duracion_minutos = (p_datos ->> 'duracion')::integer,
           activo = coalesce((p_datos ->> 'activo')::boolean, activo),
           orden = coalesce(nullif(p_datos ->> 'orden', '')::integer, orden)
     where id = p_id;
  end if;
end
$$;

-- Borra un servicio. Los turnos que ya lo usaron quedan con su nombre y precio.
create or replace function public.eliminar_servicio(p_id bigint)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  delete from public.servicios where id = p_id;
end
$$;

-- Reemplaza todos los horarios de atencion.
-- p_franjas: [{ "dia": 1, "desde": "10:00", "hasta": "13:30" }, ...]
create or replace function public.guardar_horarios(p_franjas jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_franja jsonb;
begin
  perform public.exigir_admin();
  if jsonb_typeof(p_franjas) <> 'array' then
    raise exception 'Horarios inválidos.';
  end if;

  delete from public.horarios where true;
  for v_franja in select * from jsonb_array_elements(p_franjas) loop
    if coalesce(v_franja ->> 'desde', '') !~ '^[0-2][0-9]:[0-5][0-9]$'
       or coalesce(v_franja ->> 'hasta', '') !~ '^[0-2][0-9]:[0-5][0-9]$' then
      raise exception 'Revisá las horas: van como 10:00.';
    end if;
    if (v_franja ->> 'hasta')::time <= (v_franja ->> 'desde')::time then
      raise exception 'En cada horario, la hora de cierre tiene que ser después de la de apertura.';
    end if;
    insert into public.horarios (dia_semana, desde, hasta)
    values ((v_franja ->> 'dia')::smallint, (v_franja ->> 'desde')::time, (v_franja ->> 'hasta')::time);
  end loop;

  -- Dos franjas del mismo dia no se pueden pisar.
  if exists (
    select 1
      from public.horarios una
      join public.horarios otra
        on otra.dia_semana = una.dia_semana and otra.id > una.id
       and otra.desde < una.hasta and otra.hasta > una.desde
  ) then
    raise exception 'Hay dos horarios del mismo día que se pisan.';
  end if;
end
$$;

-- Bloquea un dia entero (sin desde/hasta) o un rato. p_datos: fecha, desde, hasta, motivo.
create or replace function public.guardar_bloqueo(p_datos jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  if coalesce(p_datos ->> 'fecha', '') !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'Elegí el día.';
  end if;
  if (nullif(p_datos ->> 'desde', '') is null) <> (nullif(p_datos ->> 'hasta', '') is null) then
    raise exception 'Poné las dos horas, o ninguna para cerrar el día entero.';
  end if;
  if nullif(p_datos ->> 'desde', '') is not null
     and (p_datos ->> 'hasta')::time <= (p_datos ->> 'desde')::time then
    raise exception 'La hora de fin tiene que ser después de la de inicio.';
  end if;

  insert into public.bloqueos (fecha, desde, hasta, motivo)
  values ((p_datos ->> 'fecha')::date,
          nullif(p_datos ->> 'desde', '')::time,
          nullif(p_datos ->> 'hasta', '')::time,
          coalesce(btrim(p_datos ->> 'motivo'), ''));
end
$$;

create or replace function public.eliminar_bloqueo(p_id bigint)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  delete from public.bloqueos where id = p_id;
end
$$;

-- Guarda los datos del negocio y las reglas de la agenda.
create or replace function public.guardar_configuracion(p_datos jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  if p_datos ? 'correo_avisos' and public.limpiar_correo(p_datos ->> 'correo_avisos') is null then
    raise exception 'Revisá el mail para los avisos.';
  end if;
  update public.configuracion
     set negocio_nombre = coalesce(nullif(btrim(p_datos ->> 'negocio_nombre'), ''), negocio_nombre),
         whatsapp = coalesce(nullif(public.solo_digitos(p_datos ->> 'whatsapp'), ''), whatsapp),
         direccion = coalesce(btrim(p_datos ->> 'direccion'), direccion),
         intervalo_minutos = coalesce(nullif(p_datos ->> 'intervalo_minutos', '')::integer, intervalo_minutos),
         anticipacion_minutos = coalesce(nullif(p_datos ->> 'anticipacion_minutos', '')::integer, anticipacion_minutos),
         dias_adelante = coalesce(nullif(p_datos ->> 'dias_adelante', '')::integer, dias_adelante),
         aviso = coalesce(btrim(p_datos ->> 'aviso'), aviso),
         correo_avisos = coalesce(public.limpiar_correo(p_datos ->> 'correo_avisos'), correo_avisos)
   where id = 1;
end
$$;

-- Turnos (sin los cancelados) y movimientos entre dos fechas, para las finanzas.
create or replace function public.finanzas_datos(p_desde date, p_hasta date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  if p_hasta < p_desde or p_hasta - p_desde > 400 then
    raise exception 'Rango de fechas inválido.';
  end if;

  return jsonb_build_object(
    'turnos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', turno.id,
               'fecha', turno.fecha::text,
               'hora', public.hhmm(turno.hora),
               'servicio', turno.servicio,
               'precio', turno.precio_ars,
               'cliente', turno.cliente,
               'estado', turno.estado,
               'medio_pago', turno.medio_pago,
               'pasado', turno.fecha + turno.hora <= public.ahora_local()
             ) order by turno.fecha, turno.hora)
        from public.turnos turno
       where turno.fecha between p_desde and p_hasta
         and turno.estado <> 'cancelado'
    ), '[]'::jsonb),
    'movimientos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', movimiento.id,
               'fecha', movimiento.fecha::text,
               'tipo', movimiento.tipo,
               'categoria', movimiento.categoria,
               'detalle', movimiento.detalle,
               'monto', movimiento.monto_ars,
               'medio_pago', movimiento.medio_pago
             ) order by movimiento.fecha desc, movimiento.id desc)
        from public.movimientos movimiento
       where movimiento.fecha between p_desde and p_hasta
    ), '[]'::jsonb),
    'hoy', public.ahora_local()::date::text
  );
end
$$;

-- Crea o edita un gasto o ingreso. p_datos: fecha, tipo, categoria, detalle, monto, medio_pago.
create or replace function public.guardar_movimiento(p_id bigint, p_datos jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  if coalesce(p_datos ->> 'fecha', '') !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'Elegí el día.';
  end if;
  if coalesce(p_datos ->> 'tipo', '') not in ('ingreso', 'gasto') then
    raise exception 'Elegí si es un gasto o un ingreso.';
  end if;
  if char_length(btrim(coalesce(p_datos ->> 'categoria', ''))) = 0 then
    raise exception 'Elegí una categoría.';
  end if;
  if nullif(p_datos ->> 'monto', '') is null or (p_datos ->> 'monto')::numeric <= 0 then
    raise exception 'Escribí el monto.';
  end if;

  if p_id is null then
    insert into public.movimientos (fecha, tipo, categoria, detalle, monto_ars, medio_pago)
    values ((p_datos ->> 'fecha')::date, p_datos ->> 'tipo', btrim(p_datos ->> 'categoria'),
            coalesce(btrim(p_datos ->> 'detalle'), ''), (p_datos ->> 'monto')::numeric,
            coalesce(nullif(p_datos ->> 'medio_pago', ''), 'efectivo'));
  else
    update public.movimientos
       set fecha = (p_datos ->> 'fecha')::date,
           tipo = p_datos ->> 'tipo',
           categoria = btrim(p_datos ->> 'categoria'),
           detalle = coalesce(btrim(p_datos ->> 'detalle'), ''),
           monto_ars = (p_datos ->> 'monto')::numeric,
           medio_pago = coalesce(nullif(p_datos ->> 'medio_pago', ''), medio_pago)
     where id = p_id;
  end if;
end
$$;

create or replace function public.eliminar_movimiento(p_id bigint)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  delete from public.movimientos where id = p_id;
end
$$;

-- ===========================================================================
-- Funciones del servidor de mails (solo con la clave secreta: rol service_role)
-- ===========================================================================

-- Anota el recordatorio de los turnos de manana. La llama una vez por dia el
-- servidor (web/api/avisos.js, con el cron de vercel.json). Se puede llamar
-- varias veces: cada turno recibe un solo recordatorio.
-- No se le recuerda a quien reservo hace menos de 12 horas (recien recibio la
-- confirmacion).
create or replace function public.encolar_recordatorios()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_turno public.turnos;
  v_cuantos integer := 0;
begin
  for v_turno in
    select *
      from public.turnos turno
     where turno.fecha = public.ahora_local()::date + 1
       and turno.estado = 'reservado'
       and turno.correo <> ''
       and turno.creado < now() - interval '12 hours'
       and not exists (
         select 1 from public.avisos aviso where aviso.turno_id = turno.id and aviso.tipo = 'recordatorio'
       )
  loop
    perform public.encolar_aviso('recordatorio', v_turno);
    v_cuantos := v_cuantos + 1;
  end loop;
  return v_cuantos;
end
$$;

-- Toma hasta p_limite mails pendientes para mandarlos. Cada uno queda "tomado"
-- 5 minutos: si en ese tiempo no se marca, otro intento lo puede volver a tomar.
-- Antes descarta los que ya no tienen sentido: los de hace mas de 2 dias, los
-- de turnos que ya pasaron y las confirmaciones de turnos que se cancelaron.
create or replace function public.tomar_avisos(p_limite integer default 20)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_tomados jsonb;
begin
  update public.avisos aviso
     set estado = 'vencido'
   where aviso.estado = 'pendiente'
     and (
       aviso.creado < now() - interval '2 days'
       or (aviso.datos ->> 'fecha')::date + (aviso.datos ->> 'hora')::time <= public.ahora_local()
       or (aviso.tipo in ('reserva', 'cambio', 'recordatorio', 'local_nuevo')
           and not exists (
             select 1 from public.turnos turno where turno.id = aviso.turno_id and turno.estado = 'reservado'
           ))
     );

  with elegidos as (
    select aviso.id
      from public.avisos aviso
     where aviso.estado = 'pendiente'
       and (aviso.tomado is null or aviso.tomado < now() - interval '5 minutes')
     order by aviso.id
     limit least(greatest(coalesce(p_limite, 20), 1), 50)
       for update skip locked
  ),
  tomados as (
    update public.avisos aviso
       set tomado = now(), intentos = aviso.intentos + 1
      from elegidos
     where aviso.id = elegidos.id
    returning aviso.id, aviso.tipo, aviso.para, aviso.datos
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', tomados.id, 'tipo', tomados.tipo, 'para', tomados.para, 'datos', tomados.datos
         ) order by tomados.id), '[]'::jsonb)
    into v_tomados
    from tomados;

  return v_tomados;
end
$$;

-- Marca como mandado un mail tomado, o anota el error (p_error) para
-- reintentarlo mas tarde. Despues de 5 intentos queda como fallido.
create or replace function public.marcar_aviso(p_id bigint, p_error text default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_error is null then
    update public.avisos set estado = 'enviado', enviado = now(), error = null where id = p_id;
  else
    update public.avisos
       set error = left(p_error, 500),
           tomado = null,
           estado = case when intentos >= 5 then 'fallido' else estado end
     where id = p_id;
  end if;
end
$$;

-- ===========================================================================
-- Quien puede llamar a cada funcion.
-- Supabase le da permiso a anon y authenticated sobre toda funcion nueva de
-- "public": primero se le saca a todos y despues se da lo justo.
-- ===========================================================================
revoke all on function
  public.es_admin(),
  public.exigir_admin(),
  public.ahora_local(),
  public.minutos(time),
  public.hhmm(time),
  public.solo_digitos(text),
  public.horas_libres_internas(date, integer, bigint),
  public.bloquear_dia(date),
  public.turno_json(public.turnos),
  public.limpiar_correo(text),
  public.encolar_aviso(text, public.turnos, jsonb),
  public.avisar_cambio_de_turno(public.turnos, public.turnos),
  public.encolar_recordatorios(),
  public.tomar_avisos(integer),
  public.marcar_aviso(bigint, text),
  public.datos_publicos(),
  public.horarios_libres(bigint, date),
  public.reservar_turno(bigint, date, text, text, text, text),
  public.mis_turnos(uuid[]),
  public.cancelar_mi_turno(uuid),
  public.agenda_datos(date, date),
  public.ajustes_datos(),
  public.horas_libres_panel(date, integer, bigint),
  public.guardar_turno(bigint, jsonb),
  public.cambiar_estado_turno(bigint, text),
  public.eliminar_turno(bigint),
  public.guardar_servicio(bigint, jsonb),
  public.eliminar_servicio(bigint),
  public.guardar_horarios(jsonb),
  public.guardar_bloqueo(jsonb),
  public.eliminar_bloqueo(bigint),
  public.guardar_configuracion(jsonb),
  public.finanzas_datos(date, date),
  public.guardar_movimiento(bigint, jsonb),
  public.eliminar_movimiento(bigint)
  from public, anon, authenticated;

-- La pagina publica.
grant execute on function
  public.datos_publicos(),
  public.horarios_libres(bigint, date),
  public.reservar_turno(bigint, date, text, text, text, text),
  public.mis_turnos(uuid[]),
  public.cancelar_mi_turno(uuid)
  to anon, authenticated;

-- El panel (igual cada una vuelve a preguntar es_admin()).
grant execute on function
  public.es_admin(),
  public.agenda_datos(date, date),
  public.ajustes_datos(),
  public.horas_libres_panel(date, integer, bigint),
  public.guardar_turno(bigint, jsonb),
  public.cambiar_estado_turno(bigint, text),
  public.eliminar_turno(bigint),
  public.guardar_servicio(bigint, jsonb),
  public.eliminar_servicio(bigint),
  public.guardar_horarios(jsonb),
  public.guardar_bloqueo(jsonb),
  public.eliminar_bloqueo(bigint),
  public.guardar_configuracion(jsonb),
  public.finanzas_datos(date, date),
  public.guardar_movimiento(bigint, jsonb),
  public.eliminar_movimiento(bigint)
  to authenticated;

-- El servidor de mails.
grant execute on function
  public.encolar_recordatorios(),
  public.tomar_avisos(integer),
  public.marcar_aviso(bigint, text)
  to service_role;
