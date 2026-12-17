-- ===========================================================================
-- Contraseñas temporales del panel
-- ===========================================================================
-- Quien carga a un administrador le puede dar una contraseña temporal. Al
-- entrar con ella, el panel no deja hacer nada hasta que elija una nueva.
--
-- Como se usa (en el SQL Editor de Supabase, que corre como "postgres"):
--   select public.dar_clave_temporal('correo@gmail.com', 'la-temporal');
-- Si la persona todavia no tiene usuario: primero Authentication > Users >
-- Add user > Create new user (con Auto Confirm User), con cualquier contraseña.

-- Quien tiene que cambiar la contraseña, y cual era la temporal (cifrada),
-- para saber si de verdad la cambio. Nadie la puede leer desde afuera.
create table if not exists public.claves_temporales (
  usuario uuid primary key references auth.users (id) on delete cascade,
  clave_cifrada text not null,
  creada timestamptz not null default now()
);
revoke all on table public.claves_temporales from public, anon, authenticated, service_role;
alter table public.claves_temporales enable row level security;

-- Como esta quien llama: 'admin', 'cambiar_clave' (es administrador pero
-- entro con la temporal) o 'sin_acceso'.
create or replace function public.estado_acceso()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case
             when exists (select 1 from public.claves_temporales temporal where temporal.usuario = usuario.id)
               then 'cambiar_clave'
             else 'admin'
           end
      from auth.users usuario
      join public.administradores administrador on administrador.correo = lower(usuario.email)
     where usuario.id = auth.uid()
       and usuario.email_confirmed_at is not null
  ), 'sin_acceso')
$$;

-- es_admin (la llave de todas las funciones del panel): ahora ademas exige no
-- tener pendiente el cambio de la contraseña temporal.
create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.estado_acceso() = 'admin'
$$;

-- El panel la llama despues de guardar la contraseña nueva. Si sigue siendo
-- la temporal, no la da por cambiada.
create or replace function public.clave_cambiada()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
      from public.claves_temporales temporal
      join auth.users usuario on usuario.id = temporal.usuario
     where temporal.usuario = auth.uid()
       and usuario.encrypted_password is not distinct from temporal.clave_cifrada
  ) then
    raise exception 'Primero elegí una contraseña nueva.';
  end if;
  delete from public.claves_temporales where usuario = auth.uid();
end
$$;

-- Le pone una contraseña temporal a un administrador (solo desde el SQL Editor).
create or replace function public.dar_clave_temporal(p_correo text, p_clave text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_correo text := lower(trim(coalesce(p_correo, '')));
  v_usuario uuid;
  v_cifrada text;
begin
  if not exists (select 1 from public.administradores where correo = v_correo) then
    raise exception 'Ese mail no está en administradores. Agregalo primero.';
  end if;
  if length(coalesce(p_clave, '')) < 8 then
    raise exception 'La contraseña temporal tiene que tener al menos 8 letras o números.';
  end if;

  select id into v_usuario from auth.users where lower(email) = v_correo;
  if v_usuario is null then
    raise exception 'Ese mail todavía no tiene usuario: creálo en Authentication > Users > Add user y volvé a correr esto.';
  end if;

  v_cifrada := extensions.crypt(p_clave, extensions.gen_salt('bf'));
  update auth.users
     set encrypted_password = v_cifrada,
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         updated_at = now()
   where id = v_usuario;

  insert into public.claves_temporales (usuario, clave_cifrada) values (v_usuario, v_cifrada)
  on conflict (usuario) do update set clave_cifrada = excluded.clave_cifrada, creada = now();

  return 'Listo: ' || v_correo || ' va a tener que cambiarla al entrar.';
end
$$;

revoke all on function public.estado_acceso() from public, anon;
revoke all on function public.clave_cambiada() from public, anon;
revoke all on function public.dar_clave_temporal(text, text) from public, anon, authenticated, service_role;
grant execute on function public.estado_acceso() to authenticated;
grant execute on function public.clave_cambiada() to authenticated;
