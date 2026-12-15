-- Módulo 6: insumos, recetas que descuentan al vender, anulación, compras con gasto, conteo y permisos.
\set ON_ERROR_STOP 1
create function pg_temp.ok(c boolean, que text) returns void language plpgsql as $f$
begin if c is not true then raise exception 'FALLÓ: %', que; end if; end $f$;
create function pg_temp.falla_con(q text, msg text) returns boolean language plpgsql as $f$
begin execute q; return false; exception when others then return sqlerrm like '%' || msg || '%'; end $f$;

insert into auth.users values ('00000000-0000-0000-0000-0000000000d1'), ('00000000-0000-0000-0000-0000000000d2');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', false);
select public.crear_negocio('Pizzería Luna', 'Ana', true, null, 'premium', 'pizzeria') as neg \gset
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d2', false);
select public.crear_negocio('Café Sol', 'Beto', true, null, 'basico', 'cafeteria') as neg_b \gset
reset role;
select codigo as mesa from mesas where negocio_id = :'neg' and numero = 1 \gset
select id as prod from productos where negocio_id = :'neg' and disponible order by nombre limit 1 \gset
select id as prod_b from productos where negocio_id = :'neg_b' limit 1 \gset

-- La dueña PRO carga un proveedor e insumos.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', false);
insert into proveedores (negocio_id, nombre, contacto, plazo_dias) values (:'neg', 'Lácteos del Oeste', '11 5555 1234', 7) returning id as prov \gset
insert into insumos (negocio_id, nombre, unidad, minimo, costo, proveedor_id) values (:'neg', 'Queso muzzarella', 'kg', 2, 8000, :'prov') returning id as queso \gset
insert into insumos (negocio_id, nombre, unidad, minimo, costo) values (:'neg', 'Caja de pizza', 'unidad', 10, 300) returning id as caja \gset
select pg_temp.ok(pg_temp.falla_con(format('update insumos set stock = 99 where id = %L', :'queso'), 'permission denied'), 'el stock no se toca directo');
select pg_temp.ok(pg_temp.falla_con(format('insert into insumos (negocio_id, nombre) values (%L, ''queso muzzarella'')', :'neg'), 'insumos_nombre'), 'sin nombres repetidos');

-- Compra: 5 kg de queso a $8.500 y 50 cajas → suma stock, actualiza costo y crea el gasto (vence a 7 días).
select public.stock_compra(:'prov', '2026-12-10', jsonb_build_array(
  jsonb_build_object('insumo_id', :'queso', 'cantidad', 5, 'costo', 8500),
  jsonb_build_object('insumo_id', :'caja', 'cantidad', 50))) as gasto \gset
select pg_temp.ok((select stock = 5 and costo = 8500 from insumos where id = :'queso'), 'queso 5 kg a 8500');
select pg_temp.ok((select stock = 50 and costo = 300 from insumos where id = :'caja'), 'cajas 50, costo igual');
select pg_temp.ok((select monto = 5 * 8500 + 50 * 300 and vence = '2026-12-17' and categoria = 'proveedores' and concepto like 'Compra: 5 kg Queso%'
  from gastos where id = :'gasto'), 'gasto creado con vencimiento');

-- Receta: 0,3 kg de queso + 1 caja. Calcula el costo del producto.
select public.receta_guardar(:'prod', jsonb_build_array(
  jsonb_build_object('insumo_id', :'queso', 'cantidad', 0.3), jsonb_build_object('insumo_id', :'caja', 'cantidad', 1)));
select pg_temp.ok((select costo = 0.3 * 8500 + 300 from producto_costos where producto_id = :'prod'), 'costo del producto por receta');

-- Venta desde la mesa (sin login): 2 unidades descuentan 0,6 kg y 2 cajas.
set role anon; reset request.jwt.claim.sub;
select public.crear_pedido(:'mesa', jsonb_build_array(jsonb_build_object('producto_id', :'prod', 'cantidad', 2))) as pedido \gset
reset role;
select pg_temp.ok((select stock = 4.4 from insumos where id = :'queso'), 'venta descuenta queso');
select pg_temp.ok((select stock = 48 from insumos where id = :'caja'), 'venta descuenta cajas');

-- Cancelado: devuelve.
update pedidos set estado = 'cancelado' where id = :'pedido';
update pedidos set estado = 'cancelado' where id = :'pedido';
select pg_temp.ok((select stock = 5 from insumos where id = :'queso') and (select stock = 50 from insumos where id = :'caja'), 'cancelado devuelve una sola vez');

-- Conteo y ajuste por merma.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', false);
select pg_temp.ok(public.stock_ajustar(:'queso', 4.2, true, null) = 4.2, 'conteo deja 4,2');
select pg_temp.ok(public.stock_ajustar(:'caja', -3, false, 'Se mojaron') = 47, 'merma de 3 cajas');
select pg_temp.ok(pg_temp.falla_con(format('select public.stock_ajustar(%L, -1, true)', :'queso'), 'cantidad_invalida'), 'conteo negativo no');
select pg_temp.ok((select count(*) from stock_movimientos where insumo_id = :'queso') = 4, 'historial: compra, venta, anulación y conteo');
select pg_temp.ok((select tipo = 'conteo' and cantidad = -0.8 from stock_movimientos where insumo_id = :'queso' order by creado_at desc, tipo limit 1), 'conteo anotado como diferencia');

-- Cambiar el costo a mano recalcula el producto.
update insumos set costo = 9000 where id = :'queso';
select pg_temp.ok((select costo = 0.3 * 9000 + 300 from producto_costos where producto_id = :'prod'), 'costo recalculado');

-- Receta vacía la borra; producto de otro local no.
select public.receta_guardar(:'prod', '[]');
select pg_temp.ok((select count(*) from recetas where producto_id = :'prod') = 0, 'receta borrada');
select pg_temp.ok(pg_temp.falla_con(format('select public.receta_guardar(%L, ''[]'')', :'prod_b'), 'producto_invalido'), 'producto ajeno no');

-- Local Básico: sin stock.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d2', false);
select pg_temp.ok((select count(*) from insumos) = 0, 'básico no ve insumos ajenos');
select pg_temp.ok(pg_temp.falla_con(format('insert into insumos (negocio_id, nombre) values (%L, ''Leche'')', :'neg_b'), 'row-level security'), 'básico no carga insumos');
select pg_temp.ok(pg_temp.falla_con(format('select public.stock_ajustar(%L, 1, true)', :'queso'), 'sin_permiso'), 'básico no ajusta');
set role anon; reset request.jwt.claim.sub;
select pg_temp.ok(pg_temp.falla_con('select * from insumos', 'permission denied'), 'anon no ve insumos');
reset role;
select 'STOCK OK' as resultado;
