-- Promociones: descuento %, precio especial y "llevá N, pagá M", con días y horarios, en QR, mozo y mostrador.
-- Corre sola sobre todas las migraciones:
--   psql -d prueba -f supabase/tests/stub_supabase.sql -f supabase/migrations/<todas, en orden> -f supabase/tests/promociones.sql
\set ON_ERROR_STOP 1
create function pg_temp.falla(q text) returns boolean language plpgsql as $f$
begin execute q; return false; exception when others then return true; end $f$;
create function pg_temp.ok(cond boolean, nombre text) returns text language plpgsql as $f$
begin if cond is distinct from true then raise exception 'FALLA: %', nombre; end if; return 'ok ' || nombre; end $f$;

insert into auth.users values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000a2'), ('00000000-0000-0000-0000-0000000000a3');

set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
select public.crear_negocio('Café Promo', 'Gise', true) as neg \gset
select codigo_equipo as cod from negocios where id = :'neg' \gset
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a2';
select public.unirse_a_negocio(:'cod', 'Barra Leo') is not null;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a3';
select public.crear_negocio('Otro Café', 'Otro', true) as otro \gset

reset role;
update usuarios set rol = 'barra' where id = '00000000-0000-0000-0000-0000000000a2';
select id as medialunas from productos where nombre = 'Medialunas x2' and negocio_id = :'neg' \gset
select id as croissant from productos where nombre = 'Croissant' and negocio_id = :'neg' \gset
select id as tostado from productos where nombre = 'Tostado de jamón y queso' and negocio_id = :'neg' \gset
select id as pasteleria from categorias where nombre = 'Pastelería' and negocio_id = :'neg' \gset
select codigo as mesa from mesas where negocio_id = :'neg' order by numero limit 1 \gset
select codigo as mesa2 from mesas where negocio_id = :'neg' order by numero offset 1 limit 1 \gset

-- ── Permisos: la dueña carga promos; la barra y otro local no ──
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
insert into promociones (negocio_id, nombre, tipo, valor, producto_id) values (:'neg', 'Tostado -20 %', 'porcentaje', 20, :'tostado') returning id as p_tostado \gset
insert into promociones (negocio_id, nombre, tipo, valor, producto_id) values (:'neg', 'Croissant a 2500', 'precio', 2500, :'croissant') returning id as p_croissant \gset
select pg_temp.ok(pg_temp.falla(format($q$ insert into promociones (negocio_id, nombre, tipo, valor, producto_id) values ('%s', 'Mal', 'porcentaje', 95, '%s') $q$, :'neg', :'tostado')), 'porcentaje_max_90');
select pg_temp.ok(pg_temp.falla(format($q$ insert into promociones (negocio_id, nombre, tipo, lleva, paga, producto_id, categoria_id) values ('%s', 'Mal', 'nxm', 2, 1, '%s', '%s') $q$, :'neg', :'tostado', :'pasteleria')), 'alcance_uno_solo');
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a2';
select pg_temp.ok(pg_temp.falla(format($q$ insert into promociones (negocio_id, nombre, tipo, valor, producto_id) values ('%s', 'Barra', 'porcentaje', 10, '%s') $q$, :'neg', :'tostado')), 'barra_no_carga');
select pg_temp.ok((select count(*) from promociones) = 2, 'barra_las_ve');
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a3';
select pg_temp.ok((select count(*) from promociones) = 0, 'otro_local_no_ve');
set role anon; reset request.jwt.claim.sub;
select pg_temp.ok(pg_temp.falla($q$ select count(*) from promociones $q$) or (select count(*) from promociones) = 0, 'anon_no_ve');

-- ── Carta por QR: muestra precio con promo y la franja de promos ──
select public.carta_mesa(:'mesa') as carta \gset
select pg_temp.ok(jsonb_array_length(:'carta'::jsonb->'promos') = 2, 'carta_trae_promos');
select pg_temp.ok((
  select (p->'promo'->>'precio')::numeric = 5200 and p->'promo'->>'etiqueta' = '-20 %'
    from jsonb_array_elements(:'carta'::jsonb->'categorias') c, jsonb_array_elements(c->'productos') p
   where p->>'nombre' = 'Tostado de jamón y queso'), 'carta_tostado_5200');
select pg_temp.ok((
  select (p->'promo'->>'precio')::numeric = 2500
    from jsonb_array_elements(:'carta'::jsonb->'categorias') c, jsonb_array_elements(c->'productos') p
   where p->>'nombre' = 'Croissant'), 'carta_croissant_2500');

-- ── Pedido por QR con promos unitarias ──
select public.crear_pedido(:'mesa', jsonb_build_array(
  jsonb_build_object('producto_id', :'tostado', 'cantidad', 2),
  jsonb_build_object('producto_id', :'croissant', 'cantidad', 1))) as p1 \gset
reset role;
select pg_temp.ok((select total from pedidos where id = :'p1') = 5200 * 2 + 2500, 'total_unitarias');
select pg_temp.ok((select precio_lista = 6500 and precio_unitario = 5200 and promo = 'Tostado -20 %' from items_pedido where pedido_id = :'p1' and producto_id = :'tostado'), 'linea_tostado');

-- ── 2x1 en toda la pastelería (los productos con promo unitaria no entran) ──
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
insert into promociones (negocio_id, nombre, tipo, lleva, paga, categoria_id) values (:'neg', '2x1 pastelería', 'nxm', 2, 1, :'pasteleria') returning id as p_2x1 \gset
set role anon; reset request.jwt.claim.sub;
-- 3 medialunas + 1 tostado (que tiene su -20 %): sale gratis 1 medialuna
select public.crear_pedido(:'mesa', jsonb_build_array(
  jsonb_build_object('producto_id', :'medialunas', 'cantidad', 3),
  jsonb_build_object('producto_id', :'tostado', 'cantidad', 1))) as p2 \gset
reset role;
select pg_temp.ok((select total from pedidos where id = :'p2') = 2400 * 2 + 5200, 'total_2x1_con_impar');
select pg_temp.ok((select count(*) = 1 from items_pedido where pedido_id = :'p2' and precio_unitario = 0 and cantidad = 1 and promo = '2x1 pastelería'), 'linea_gratis_aparte');
select pg_temp.ok((select sum(cantidad) = 3 from items_pedido where pedido_id = :'p2' and producto_id = :'medialunas'), 'no_se_pierden_unidades');

-- Sin las unitarias, 2x1 mezclando productos: sale gratis el más barato
update promociones set activa = false where id in (:'p_tostado', :'p_croissant');
set role anon;
select public.crear_pedido(:'mesa2', jsonb_build_array(
  jsonb_build_object('producto_id', :'croissant', 'cantidad', 1),
  jsonb_build_object('producto_id', :'medialunas', 'cantidad', 1))) as p3 \gset
reset role;
select pg_temp.ok((select total from pedidos where id = :'p3') = 3000, 'gratis_el_mas_barato');
select pg_temp.ok((select precio_unitario = 0 and precio_lista = 2400 from items_pedido where pedido_id = :'p3' and producto_id = :'medialunas'), 'medialuna_gratis');

-- 3x2 gana sobre 2x1 si es mejor para el cliente; acá 2x1 (50 %) gana sobre 3x2 (33 %)
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
insert into promociones (negocio_id, nombre, tipo, lleva, paga, producto_id) values (:'neg', '3x2 medialunas', 'nxm', 3, 2, :'medialunas');
reset role;
select pg_temp.ok((public.promo_nxm(p)).nombre = '2x1 pastelería', 'elige_el_mejor_nxm') from productos p where p.id = :'medialunas';

-- ── Días y horarios ──
reset role;
update promociones set activa = false;
insert into promociones (negocio_id, nombre, tipo, valor, producto_id, dias)
  values (:'neg', 'Hoy no', 'porcentaje', 50, :'tostado',
          array[(extract(dow from now() at time zone 'America/Argentina/Buenos_Aires')::int + 1) % 7]);
insert into promociones (negocio_id, nombre, tipo, valor, producto_id, hora_desde, hora_hasta)
  values (:'neg', 'Fuera de hora', 'porcentaje', 50, :'croissant',
          ((now() at time zone 'America/Argentina/Buenos_Aires') + interval '2 hours')::time,
          ((now() at time zone 'America/Argentina/Buenos_Aires') + interval '3 hours')::time);
insert into promociones (negocio_id, nombre, tipo, valor, producto_id, hora_desde, hora_hasta, dias)
  values (:'neg', 'Ahora sí', 'porcentaje', 10, :'medialunas',
          ((now() at time zone 'America/Argentina/Buenos_Aires') - interval '1 hour')::time,
          ((now() at time zone 'America/Argentina/Buenos_Aires') + interval '1 hour')::time,
          array[extract(dow from now() at time zone 'America/Argentina/Buenos_Aires')::int]);
insert into promociones (negocio_id, nombre, tipo, valor, producto_id, hasta)
  values (:'neg', 'Vencida', 'porcentaje', 50, :'tostado', public.hoy_ar() - 1);
select pg_temp.ok(jsonb_array_length(public.promos_vigentes(:'neg')) = 1, 'solo_la_vigente');
select pg_temp.ok((public.promos_vigentes(:'neg')->0->>'nombre') = 'Ahora sí', 'la_vigente_es_ahora_si');

-- ── Mostrador también aplica la promo ──
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a2';
select public.venta_mostrador(jsonb_build_array(jsonb_build_object('producto_id', :'medialunas', 'cantidad', 1)), 'efectivo', false) as v \gset
select pg_temp.ok((:'v'::jsonb->>'total')::numeric = 2160, 'mostrador_con_promo');
select pg_temp.ok((public.carta_mostrador()->'promos'->0->>'etiqueta') = '-10 %', 'carta_mostrador_promos');

reset role;
select 'PROMOCIONES OK';
