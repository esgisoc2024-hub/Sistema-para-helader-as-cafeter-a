-- Integraciones con apps de delivery (Rappi y PedidosYa).
-- Cada local tramita sus propias credenciales con la app y el dueño las carga en Configuración → Integraciones.
-- La clave secreta se guarda pero nunca vuelve al navegador: el panel solo sabe si está cargada.

create table public.integraciones (
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  app text not null check (app in ('rappi', 'pedidosya')),
  client_id text not null check (length(client_id) between 1 and 200),
  client_secret text not null check (length(client_secret) between 1 and 500),
  tienda_id text not null check (length(tienda_id) between 1 and 100),
  actualizado_at timestamptz not null default now(),
  primary key (negocio_id, app)
);
alter table public.integraciones enable row level security; -- sin políticas: se lee y se guarda por funciones
revoke all on public.integraciones from public, anon, authenticated;

-- El dueño ve qué apps tiene cargadas (sin la clave secreta).
create or replace function public.mis_integraciones() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.mi_rol() is distinct from 'duenio' then raise exception 'sin_permiso'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('app', app, 'client_id', client_id, 'tienda_id', tienda_id, 'actualizado_at', actualizado_at) order by app)
    from integraciones where negocio_id = public.mi_negocio()
  ), '[]'::jsonb);
end $$;

-- El dueño guarda o actualiza las credenciales. Si deja la clave secreta vacía, se mantiene la que ya estaba.
create or replace function public.guardar_integracion(p_app text, p_client_id text, p_client_secret text, p_tienda_id text) returns void
language plpgsql security definer set search_path = public as $$
declare v_id text := trim(coalesce(p_client_id, ''));
        v_secreto text := trim(coalesce(p_client_secret, ''));
        v_tienda text := trim(coalesce(p_tienda_id, ''));
begin
  if public.mi_rol() is distinct from 'duenio' then raise exception 'sin_permiso'; end if;
  if p_app not in ('rappi', 'pedidosya') then raise exception 'app_invalida'; end if;
  if v_id = '' or v_tienda = '' then raise exception 'faltan_datos'; end if;
  if v_secreto = '' then
    update integraciones set client_id = v_id, tienda_id = v_tienda, actualizado_at = now()
    where negocio_id = public.mi_negocio() and app = p_app;
    if not found then raise exception 'falta_secreto'; end if;
  else
    insert into integraciones (negocio_id, app, client_id, client_secret, tienda_id)
    values (public.mi_negocio(), p_app, v_id, v_secreto, v_tienda)
    on conflict (negocio_id, app) do update
      set client_id = excluded.client_id, client_secret = excluded.client_secret,
          tienda_id = excluded.tienda_id, actualizado_at = now();
  end if;
end $$;

create or replace function public.borrar_integracion(p_app text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.mi_rol() is distinct from 'duenio' then raise exception 'sin_permiso'; end if;
  delete from integraciones where negocio_id = public.mi_negocio() and app = p_app;
end $$;

revoke execute on function public.mis_integraciones() from public, anon;
revoke execute on function public.guardar_integracion(text, text, text, text) from public, anon;
revoke execute on function public.borrar_integracion(text) from public, anon;
grant execute on function public.mis_integraciones() to authenticated;
grant execute on function public.guardar_integracion(text, text, text, text) to authenticated;
grant execute on function public.borrar_integracion(text) to authenticated;
