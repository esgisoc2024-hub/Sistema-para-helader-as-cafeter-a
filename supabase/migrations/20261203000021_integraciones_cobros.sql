-- Integraciones de cobro: Mercado Pago y Nave se suman a Rappi y PedidosYa.
-- Mercado Pago usa Public Key + Access Token (no tiene ID de local), así que tienda_id pasa a ser opcional para esa app.

alter table public.integraciones drop constraint if exists integraciones_app_check;
alter table public.integraciones add constraint integraciones_app_check
  check (app in ('rappi', 'pedidosya', 'mercadopago', 'nave'));
alter table public.integraciones drop constraint if exists integraciones_tienda_id_check;
alter table public.integraciones add constraint integraciones_tienda_id_check
  check (length(tienda_id) <= 100);

create or replace function public.guardar_integracion(p_app text, p_client_id text, p_client_secret text, p_tienda_id text) returns void
language plpgsql security definer set search_path = public as $$
declare v_id text := trim(coalesce(p_client_id, ''));
        v_secreto text := trim(coalesce(p_client_secret, ''));
        v_tienda text := trim(coalesce(p_tienda_id, ''));
begin
  if public.mi_rol() is distinct from 'duenio' then raise exception 'sin_permiso'; end if;
  if p_app not in ('rappi', 'pedidosya', 'mercadopago', 'nave') then raise exception 'app_invalida'; end if;
  if v_id = '' or (v_tienda = '' and p_app <> 'mercadopago') then raise exception 'faltan_datos'; end if;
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
