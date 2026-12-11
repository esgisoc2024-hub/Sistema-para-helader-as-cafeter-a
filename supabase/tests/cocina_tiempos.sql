-- Módulo 7: estación y tiempo de cada ítem, pedido listo cuando terminan todas sus estaciones, tiempos reales.
\set ON_ERROR_STOP 1
create function pg_temp.ok(c boolean, que text) returns void language plpgsql as $f$
begin if c is not true then raise exception 'FALLÓ: %', que; end if; end $f$;
create function pg_temp.falla_con(q text, msg text) returns boolean language plpgsql as $f$
begin execute q; return false; exception when others then return sqlerrm like '%' || msg || '%'; end $f$;

insert into auth.users values ('00000000-0000-0000-0000-0000000000f1'), ('00000000-0000-0000-0000-0000000000f2');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
select public.crear_negocio('Pizzería Luna', 'Ana', true, null, 'premium', 'pizzeria') as neg \gset
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f2', false);
select public.crear_negocio('Otro', 'Beto', true, null, 'premium', 'cafeteria') is not null as otro \gset
reset role;
select codigo as mesa from mesas where negocio_id = :'neg' and numero = 1 \gset
-- Dos categorías: una de cocina (20 min) y otra de barra (3 min); un producto de cocina tarda 25.
create temp view simples as select p.id, p.categoria_id from productos p
  where p.negocio_id = :'neg' and p.disponible and not exists (select 1 from producto_grupos g where g.producto_id = p.id and g.minimo > 0);
select categoria_id as cat_c, id as pc from simples order by categoria_id limit 1 \gset
select categoria_id as cat_b, id as pb from simples where categoria_id <> :'cat_c' limit 1 \gset
update categorias set minutos = 20 where id = :'cat_c';
update categorias set estacion = 'barra', minutos = 3 where id = :'cat_b';
update productos set minutos = 25 where id = :'pc';

set role anon; reset request.jwt.claim.sub;
select public.crear_pedido(:'mesa', jsonb_build_array(jsonb_build_object('producto_id', :'pc', 'cantidad', 1),
  jsonb_build_object('producto_id', :'pb', 'cantidad', 2))) as ped \gset
select public.crear_pedido(:'mesa', jsonb_build_array(jsonb_build_object('producto_id', :'pb', 'cantidad', 1))) as ped2 \gset
reset role;
select pg_temp.ok((select minutos_objetivo = 25 from pedidos where id = :'ped'), 'objetivo = el mayor (25)');
select pg_temp.ok((select minutos_objetivo = 3 from pedidos where id = :'ped2'), 'solo barra: 3 min');
select pg_temp.ok((select array_agg(distinct estacion order by estacion) = '{barra,cocina}' from items_pedido where pedido_id = :'ped'), 'ítems con estación');

-- El personal del local marca las estaciones.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
select pg_temp.ok(public.estacion_lista(:'ped', 'barra') = 'preparando', 'barra lista, falta cocina');
select pg_temp.ok((select estado = 'preparando' and estaciones_listas = '{barra}' from pedidos where id = :'ped'), 'sigue preparando');
select pg_temp.ok(public.estacion_lista(:'ped', 'barra') = 'preparando', 'repetir no cambia');
select pg_temp.ok(public.estacion_lista(:'ped', 'cocina') = 'listo', 'cocina lista: pedido listo');
select pg_temp.ok((select estado = 'listo' and listo_at is not null from pedidos where id = :'ped'), 'listo con hora');
select pg_temp.ok(public.estacion_lista(:'ped2', 'barra') = 'listo', 'pedido solo de barra listo de una');
select pg_temp.ok(pg_temp.falla_con(format('select public.estacion_lista(%L, ''horno'')', :'ped'), 'estacion_invalida'), 'estación rara no');

-- Tiempos reales (forzamos horas para el reporte).
reset role;
update pedidos set creado_at = now() - interval '30 minutes', listo_at = now() where id = :'ped';
update pedidos set creado_at = now() - interval '2 minutes', listo_at = now() where id = :'ped2';
set role authenticated;
select public.tiempos_cocina(now() - interval '1 day', now() + interval '1 hour') as t \gset
select pg_temp.ok((:'t'::jsonb->>'pedidos')::int = 2 and (:'t'::jsonb->>'tarde')::int = 1 and (:'t'::jsonb->>'promedio')::numeric = 16, 'promedio 16 min, 1 tarde');

-- Otro local no toca este pedido; anon no ve reportes.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f2', false);
select pg_temp.ok(pg_temp.falla_con(format('select public.estacion_lista(%L, ''cocina'')', :'ped'), 'pedido_invalido'), 'otro local no');
set role anon; reset request.jwt.claim.sub;
select pg_temp.ok(pg_temp.falla_con('select public.tiempos_cocina(now(), now())', 'permission denied'), 'anon no');
reset role;
select 'COCINA TIEMPOS OK' as resultado;
