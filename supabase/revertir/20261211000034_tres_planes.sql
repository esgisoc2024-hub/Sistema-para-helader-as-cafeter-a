-- Vuelve atrás la migración 20261211000034_tres_planes.sql.
-- OJO: si algún local ya quedó con el plan "inicial", primero se lo pasa a "basico" (si no, las reglas viejas no entran).
update public.negocios set plan = 'basico' where plan = 'inicial';
update public.negocios set plan_solicitado = 'basico' where plan_solicitado = 'inicial';
update public.negocios set mp_plan = 'basico' where mp_plan = 'inicial';

alter table public.negocios drop constraint if exists negocios_plan_check;
alter table public.negocios add constraint negocios_plan_check check (plan in ('basico', 'premium'));
alter table public.negocios drop constraint if exists negocios_plan_solicitado_check;
alter table public.negocios add constraint negocios_plan_solicitado_check check (plan_solicitado in ('basico', 'premium'));
alter table public.negocios drop constraint if exists negocios_mp_plan_check;
alter table public.negocios add constraint negocios_mp_plan_check check (mp_plan in ('basico', 'premium'));

-- Precios anteriores
alter table public.plataforma_config alter column precio_basico set default 60000;
alter table public.plataforma_config alter column precio_premium set default 90000;
update public.plataforma_config set precio_basico = 60000, precio_premium = 90000 where id = 1;
-- precio_inicial queda (no molesta). Las funciones vuelven a su versión anterior corriendo de nuevo:
--   plan_vigente, mi_suscripcion, config_publica, mp_registrar_suscripcion, carta_mesa, crear_pedido, avisos_pendientes → 20261126000015_prueba_y_suscripcion.sql
--   crear_negocio → 20261130000016_rubros.sql
--   llamar_desde_mesa → 20261203000023_codigo_largo_y_llamado.sql
-- Con las versiones nuevas puestas y ningún local en "inicial", todo funciona igual que antes, así que no es urgente.

-- admin_guardar_config vuelve a 5 parámetros.
drop function if exists public.admin_guardar_config(int, int, numeric, numeric, text, numeric);
create function public.admin_guardar_config(
  p_dias_prueba int, p_dias_gracia int, p_precio_basico numeric, p_precio_premium numeric, p_email_avisos text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'sin_permiso'; end if;
  update plataforma_config set dias_prueba = p_dias_prueba, dias_gracia = p_dias_gracia,
    precio_basico = p_precio_basico, precio_premium = p_precio_premium,
    email_avisos = coalesce(nullif(trim(p_email_avisos), ''), email_avisos), updated_at = now()
   where id = 1;
end $$;
revoke execute on function public.admin_guardar_config(int, int, numeric, numeric, text) from public, anon;
grant execute on function public.admin_guardar_config(int, int, numeric, numeric, text) to authenticated;
