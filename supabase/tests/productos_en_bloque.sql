-- Módulo 2: carga masiva de la carta y suba de precios en bloque.
\set ON_ERROR_STOP 1
create function pg_temp.error(q text) returns text language plpgsql as $f$
begin execute q; return null; exception when others then return sqlerrm; end $f$;

insert into auth.users values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000a2');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
select public.crear_negocio('Pizzería Test', 'Ana', false) as neg \gset
reset role;
update negocios set plan = 'basico', plan_solicitado = 'basico' where id = :'neg';
insert into categorias (negocio_id, nombre, orden) values (:'neg', 'Pizzas', 1);
insert into productos (negocio_id, categoria_id, nombre, precio) select :'neg', id, 'Muzzarella', 9000 from categorias where negocio_id = :'neg';
set role authenticated;

-- Básico: importa productos y categorías, no guarda costos
select r->>'creados' = '2' and r->>'actualizados' = '1' and r->>'categorias' = '1' and r->>'costos' = '0' as importa_basico
  from public.importar_carta('[
    {"nombre":"muzzarella","categoria":"PIZZAS","precio":"9500","costo":"3000"},
    {"nombre":"Fugazzeta","categoria":"Pizzas","precio":11000,"descripcion":"Con cebolla"},
    {"nombre":"Coca 500","categoria":"Bebidas","precio":2500.5}]'::jsonb) r;
select count(*) = 3 and sum(precio) = 23000.5 as productos_ok from productos;
select count(*) = 2 as categorias_ok from categorias;
select count(*) = 0 as sin_costos from producto_costos;

-- Premium: guarda costos
reset role; update negocios set plan = 'premium' where id = :'neg'; set role authenticated;
select r->>'costos' = '1' as costo_premium from public.importar_carta('[{"nombre":"Fugazzeta","categoria":"Pizzas","precio":12000,"costo":4000}]') r;
select costo = 4000 from producto_costos;

-- Filas malas, vacío, demasiadas
select pg_temp.error($q$ select public.importar_carta('[{"nombre":"","categoria":"X","precio":1}]') $q$) like '%importar_fila_invalida%' as sin_nombre;
select pg_temp.error($q$ select public.importar_carta('[{"nombre":"A","categoria":"X","precio":"abc"}]') $q$) like '%importar_fila_invalida%' as precio_malo;
select pg_temp.error($q$ select public.importar_carta('[{"nombre":"A","categoria":"X","precio":-5}]') $q$) like '%importar_fila_invalida%' as precio_negativo;
select pg_temp.error($q$ select public.importar_carta('[]') $q$) like '%importar_vacio%' as vacio;
select pg_temp.error(format($q$ select public.importar_carta('%s') $q$, (select jsonb_agg(jsonb_build_object('nombre','P'||g,'categoria','X','precio',1)) from generate_series(1,501) g))) like '%importar_demasiadas%' as demasiadas;
-- Una fila mala no deja nada a medias
select count(*) = 3 as nada_a_medias from productos;

-- Subir precios: +10% a Pizzas redondeando a 100 → 9500→10500, 12000→13200
select id as pizzas from categorias where nombre = 'Pizzas' \gset
select (public.ajustar_precios(:'pizzas', 'porcentaje', 10, 100))->>'productos' = '2' as ajusta_dos;
select string_agg(precio::text, ',' order by nombre) = '13200.00,10500.00' as precios_ok from productos where categoria_id = :'pizzas';
-- Toda la carta +500
select (public.ajustar_precios(null, 'monto', 500, 1))->>'productos' = '3' as ajusta_toda;
select precio = 3000.5 as bebida_ok from productos where nombre = 'Coca 500';
reset role;
select count(*) = 7 as historial_ok from precios_historial; -- 2 por la importación + 2 + 3
set role authenticated;
select pg_temp.error(format($q$ select public.ajustar_precios('%s', 'porcentaje', 500, 1) $q$, :'pizzas')) like '%ajuste_invalido%' as tope_pct;
select pg_temp.error($q$ select public.ajustar_precios(null, 'otra', 5, 1) $q$) like '%ajuste_invalido%' as modo_malo;
select pg_temp.error($q$ select public.ajustar_precios(null, 'porcentaje', 5, 7) $q$) like '%ajuste_invalido%' as redondeo_malo;

-- Otro local no toca esta carta
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a2';
select public.crear_negocio('Otro', 'Leo', false) is not null;
select pg_temp.error(format($q$ select public.ajustar_precios('%s', 'porcentaje', 10, 1) $q$, :'pizzas')) like '%ajuste_invalido%' as otro_local_no;
-- Un mozo no puede
reset role;
select codigo_equipo as cod from negocios where id = :'neg' \gset
insert into auth.users values ('00000000-0000-0000-0000-0000000000a3');
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a3';
select public.unirse_a_negocio(:'cod', 'Mozo') is not null;
select pg_temp.error($q$ select public.importar_carta('[{"nombre":"A","categoria":"X","precio":1}]') $q$) like '%sin_permiso%' as mozo_no_importa;
select pg_temp.error($q$ select public.ajustar_precios(null, 'monto', 1, 1) $q$) like '%sin_permiso%' as mozo_no_ajusta;
set role anon;
select pg_temp.error($q$ select public.importar_carta('[]') $q$) is not null as anon_no;
reset role;
select 'PRODUCTOS EN BLOQUE OK' as resultado;
