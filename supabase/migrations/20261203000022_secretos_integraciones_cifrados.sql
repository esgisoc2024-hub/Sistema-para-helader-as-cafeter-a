-- Las claves secretas de las integraciones (Rappi, PedidosYa, Mercado Pago, Nave) pasan a guardarse cifradas en Supabase Vault.
-- Antes estaban en texto plano en la tabla `integraciones`: una filtración de la base habría expuesto las credenciales de todos los locales.
-- La app no cambia: mis_integraciones / guardar_integracion / borrar_integracion mantienen el mismo contrato.
-- El único camino para leer una clave en claro es secreto_integracion(), reservado a service_role (funciones de servidor).

alter table public.integraciones add column client_secret_id uuid;

-- Si ya había credenciales guardadas, se mueven al Vault antes de borrar la columna en claro.
do $$
declare r record; v_id uuid;
begin
  for r in select negocio_id, app, client_secret from public.integraciones loop
    v_id := vault.create_secret(r.client_secret, 'integracion:' || r.negocio_id || ':' || r.app, 'Credencial de ' || r.app);
    update public.integraciones set client_secret_id = v_id where negocio_id = r.negocio_id and app = r.app;
  end loop;
end $$;

alter table public.integraciones alter column client_secret_id set not null;
alter table public.integraciones drop column client_secret;

-- Al borrar una integración (o el local entero) se borra también su secreto del Vault.
create or replace function public.tg_integracion_borrar_secreto() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from vault.secrets where id = old.client_secret_id;
  return old;
end $$;
revoke execute on function public.tg_integracion_borrar_secreto() from public, anon, authenticated;
create trigger integracion_borrar_secreto after delete on public.integraciones
  for each row execute function public.tg_integracion_borrar_secreto();

-- Mismo contrato que antes: si la clave secreta viene vacía, se mantiene la que ya estaba.
create or replace function public.guardar_integracion(p_app text, p_client_id text, p_client_secret text, p_tienda_id text) returns void
language plpgsql security definer set search_path = public as $$
declare v_id text := trim(coalesce(p_client_id, ''));
        v_secreto text := trim(coalesce(p_client_secret, ''));
        v_tienda text := trim(coalesce(p_tienda_id, ''));
        v_neg uuid := public.mi_negocio();
        v_sec uuid;
begin
  if public.mi_rol() is distinct from 'duenio' then raise exception 'sin_permiso'; end if;
  if p_app not in ('rappi', 'pedidosya', 'mercadopago', 'nave') then raise exception 'app_invalida'; end if;
  if v_id = '' or (v_tienda = '' and p_app <> 'mercadopago') then raise exception 'faltan_datos'; end if;
  if length(v_secreto) > 500 then raise exception 'secreto_muy_largo'; end if;

  select client_secret_id into v_sec from integraciones where negocio_id = v_neg and app = p_app;
  if v_secreto = '' then
    if v_sec is null then raise exception 'falta_secreto'; end if;
    update integraciones set client_id = v_id, tienda_id = v_tienda, actualizado_at = now()
    where negocio_id = v_neg and app = p_app;
  elsif v_sec is null then
    v_sec := vault.create_secret(v_secreto, 'integracion:' || v_neg || ':' || p_app, 'Credencial de ' || p_app);
    insert into integraciones (negocio_id, app, client_id, client_secret_id, tienda_id)
    values (v_neg, p_app, v_id, v_sec, v_tienda);
  else
    perform vault.update_secret(v_sec, v_secreto);
    update integraciones set client_id = v_id, tienda_id = v_tienda, actualizado_at = now()
    where negocio_id = v_neg and app = p_app;
  end if;
end $$;

-- Lectura de la clave en claro: solo para código de servidor (Edge Functions con service_role). Nunca desde el navegador.
create or replace function public.secreto_integracion(p_negocio uuid, p_app text) returns text
language sql stable security definer set search_path = public as $$
  select d.decrypted_secret from integraciones i
  join vault.decrypted_secrets d on d.id = i.client_secret_id
  where i.negocio_id = p_negocio and i.app = p_app
$$;
revoke execute on function public.secreto_integracion(uuid, text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.secreto_integracion(uuid, text) to service_role;
  end if;
end $$;
