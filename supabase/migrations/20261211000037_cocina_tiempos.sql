-- Módulo 7: cocina con tiempos reales y estaciones (plan PRO = 'premium' en la base).
-- Cada categoría va a Cocina o Barra y tiene un tiempo de preparación (un producto puede cambiarlo).
-- El pedido guarda su tiempo objetivo (el mayor de sus productos) y qué estaciones ya terminaron:
-- está listo cuando terminan todas las que tiene. Reportes suma los tiempos reales.
-- Aditiva: solo agrega columnas y funciones. Para volver atrás: supabase/revertir/20261211000037_cocina_tiempos.sql

alter table public.categorias
  add column if not exists estacion text not null default 'cocina' check (estacion in ('cocina', 'barra')),
  add column if not exists minutos int check (minutos between 1 and 240);
alter table public.productos
  add column if not exists minutos int check (minutos between 1 and 240);
alter table public.items_pedido
  add column if not exists estacion text check (estacion in ('cocina', 'barra'));
alter table public.pedidos
  add column if not exists minutos_objetivo int check (minutos_objetivo between 1 and 240),
  add column if not exists estaciones_listas text[] not null default '{}';

-- Al cargar cada ítem: copia su estación y sube el tiempo objetivo del pedido si este producto tarda más.
create or replace function public.tg_item_estacion() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_est text; v_min int;
begin
  select c.estacion, coalesce(p.minutos, c.minutos) into v_est, v_min
    from productos p left join categorias c on c.id = p.categoria_id where p.id = new.producto_id;
  new.estacion := coalesce(v_est, 'cocina');
  if v_min is not null then
    update pedidos set minutos_objetivo = greatest(coalesce(minutos_objetivo, 0), v_min)
     where id = new.pedido_id and coalesce(minutos_objetivo, 0) < v_min;
  end if;
  return new;
end $$;
drop trigger if exists item_estacion on public.items_pedido;
create trigger item_estacion before insert on public.items_pedido for each row execute function public.tg_item_estacion();

-- Una estación terminó su parte. Si ya terminaron todas las del pedido, pasa a "Para entregar".
create or replace function public.estacion_lista(p_pedido uuid, p_estacion text) returns text
language plpgsql security definer set search_path = public as $$
declare p pedidos; v_faltan int;
begin
  if p_estacion not in ('cocina', 'barra') then raise exception 'estacion_invalida'; end if;
  select * into p from pedidos where id = p_pedido and negocio_id = public.mi_negocio() for update;
  if p.id is null then raise exception 'pedido_invalido'; end if;
  if p.estado not in ('nuevo', 'preparando') then return p.estado; end if;
  update pedidos set estaciones_listas = array(select distinct unnest(estaciones_listas || p_estacion))
   where id = p.id returning * into p;
  select count(distinct coalesce(i.estacion, 'cocina')) into v_faltan from items_pedido i
   where i.pedido_id = p.id and not (coalesce(i.estacion, 'cocina') = any(p.estaciones_listas));
  update pedidos set estado = case when v_faltan = 0 then 'listo' else 'preparando' end where id = p.id;
  return case when v_faltan = 0 then 'listo' else 'preparando' end;
end $$;

-- Tiempos reales de cocina (de que entra el pedido a que está listo), para Reportes.
create or replace function public.tiempos_cocina(p_desde timestamptz, p_hasta timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_neg uuid := public.mi_negocio();
begin
  if v_neg is null or not public.puede_administrar() then raise exception 'sin_permiso'; end if;
  return (
    with t as (
      select p.id, extract(epoch from (p.listo_at - p.creado_at)) / 60.0 min, coalesce(p.minutos_objetivo, 10) objetivo,
             extract(hour from p.creado_at at time zone 'America/Argentina/Buenos_Aires')::int hora
        from pedidos p
       where p.negocio_id = v_neg and p.listo_at is not null and p.estado <> 'cancelado'
         and p.creado_at >= p_desde and p.creado_at < p_hasta
         and p.listo_at - p.creado_at between interval '0' and interval '6 hours'
    )
    select jsonb_build_object(
      'pedidos', (select count(*) from t),
      'promedio', (select round(avg(min)::numeric, 1) from t),
      'tarde', (select count(*) filter (where min > objetivo) from t),
      'por_hora', coalesce((select jsonb_agg(jsonb_build_object('hora', hora, 'promedio', round(avg_min::numeric, 1), 'pedidos', n) order by hora)
                   from (select hora, avg(min) avg_min, count(*) n from t group by hora) h), '[]'::jsonb),
      'por_producto', coalesce((select jsonb_agg(jsonb_build_object('nombre', nombre, 'promedio', round(avg_min::numeric, 1), 'pedidos', n,
                       'objetivo', objetivo) order by avg_min desc)
                   from (select i.nombre_producto nombre, avg(t.min) avg_min, count(distinct t.id) n, max(t.objetivo) objetivo
                           from t join items_pedido i on i.pedido_id = t.id
                          group by i.nombre_producto having count(distinct t.id) >= 2
                          order by avg(t.min) desc limit 10) x), '[]'::jsonb)
    ));
end $$;

revoke execute on function public.tg_item_estacion() from public, anon, authenticated;
revoke execute on function public.estacion_lista(uuid, text), public.tiempos_cocina(timestamptz, timestamptz) from public, anon;
grant execute on function public.estacion_lista(uuid, text), public.tiempos_cocina(timestamptz, timestamptz) to authenticated;
