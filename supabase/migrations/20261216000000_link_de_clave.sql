-- ===========================================================================
-- Link para elegir la contraseña del panel (primera vez u olvido)
-- ===========================================================================
-- El servidor (web/api/recuperar.js) pregunta aca si un mail es administrador
-- antes de mandarle el link, y de paso trae los datos del local para el mail.
-- Solo la puede llamar el servidor, con la clave secreta (service_role).

create or replace function public.datos_link_clave(p_correo text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'es_admin', exists (
      select 1 from public.administradores where correo = lower(trim(coalesce(p_correo, '')))
    ),
    'negocio', (
      select jsonb_build_object('nombre', negocio_nombre, 'direccion', direccion, 'whatsapp', whatsapp)
        from public.configuracion
       where id = 1
    )
  )
$$;

revoke all on function public.datos_link_clave(text) from public, anon, authenticated;
grant execute on function public.datos_link_clave(text) to service_role;
