-- Módulo 9: reportes PRO (solo lectura). Arma ventas de mesa y mostrador y revisa cada parte del reporte.
--   psql -d prueba -f supabase/tests/stub_supabase.sql -f supabase/migrations/<todas, en orden> -f supabase/tests/reportes_pro.sql
\set ON_ERROR_STOP 1
create function pg_temp.ok(c boolean, que text) returns void language plpgsql as $f$
begin if c is not true then raise exception 'FALLÓ: %', que; end if; end $f$;
create function pg_temp.falla_con(q text, msg text) returns boolean language plpgsql as $f$
begin execute q; return false; exception when others then return sqlerrm like '%' || msg || '%'; end $f$;

insert into auth.users values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000a2'), ('00000000-0000-0000-0000-0000000000a3');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select public.crear_negocio('Bar Sol', 'Ana', true, null, 'premium', 'bar') as neg \gset
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
select public.crear_negocio('Café Básico', 'Beto', true, null, 'basico', 'cafeteria') is not null as otro \gset
reset role;
select id as mesa_id, codigo as mesa from mesas where negocio_id = :'neg' and numero = 1 \gset
create temp view simples as select p.id, p.precio from productos p
  where p.negocio_id = :'neg' and p.disponible and not exists (select 1 from producto_grupos g where g.producto_id = p.id and g.minimo > 0);
select id as p1, precio as pr1 from simples order by id limit 1 \gset
select id as p2, precio as pr2 from simples order by id offset 1 limit 1 \gset
insert into producto_costos (producto_id, negocio_id, costo) values (:'p1', :'neg', 100);

-- Mesa por QR: 2 de p1, se cierra con tarjeta.
set role anon; reset request.jwt.claim.sub;
select public.crear_pedido(:'mesa', jsonb_build_array(jsonb_build_object('producto_id', :'p1', 'cantidad', 2))) is not null as pedido_qr \gset
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select public.cerrar_mesa(:'mesa_id', 'tarjeta') is not null as cerro \gset
-- Mostrador (con caja abierta): delivery con descuento 50 pagado con transferencia; uno para llevar que se cancela.
select public.abrir_caja_mostrador(0) is not null as caja \gset
select public.cobrar_mostrador(jsonb_build_array(jsonb_build_object('producto_id', :'p2', 'cantidad', 1)),
  jsonb_build_array(jsonb_build_object('medio', 'transferencia', 'monto', :pr2 - 50)), false, 'delivery',
  '{"nombre":"Juan","telefono":"1155556666","direccion":"Calle 1"}', 50, 'Amigo') is not null as delivery \gset
select public.cobrar_mostrador(jsonb_build_array(jsonb_build_object('producto_id', :'p1', 'cantidad', 1)),
  jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'monto', :pr1)), false, 'llevar', '{"nombre":"Caro"}') as llevar \gset
reset role;
update pedidos set estado = 'cancelado' where id = (:'llevar'::jsonb->>'pedido')::uuid;
update cuentas set abierta_at = cerrada_at - interval '45 minutes' where mesa_id = :'mesa_id';

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select public.reporte_pro(now() - interval '1 day', now() + interval '1 minute') as r \gset
select pg_temp.ok((:'r'::jsonb#>>'{resumen,cobrado}')::numeric = 2 * :pr1 + :pr2 - 50 + :pr1, 'cobrado (el cancelado ya se había cobrado)');
select pg_temp.ok((:'r'::jsonb#>>'{resumen,pedidos}')::int = 2, 'pedidos sin cancelados');
select pg_temp.ok((:'r'::jsonb#>>'{resumen,cobros}')::int = 3, 'cobros');
select pg_temp.ok((:'r'::jsonb#>>'{resumen,descuentos}')::numeric = 50 and (:'r'::jsonb#>>'{resumen,con_descuento}')::int = 1, 'descuentos');
select pg_temp.ok((:'r'::jsonb#>>'{resumen,cancelados}')::int = 1 and (:'r'::jsonb#>>'{resumen,cancelado_importe}')::numeric = :pr1, 'cancelados');
select pg_temp.ok(:'r'::jsonb#>>'{descuentos_motivo,0,motivo}' = 'Amigo', 'motivo del descuento');
select pg_temp.ok((select array_agg(e->>'canal' order by e->>'canal') = '{delivery,mesa_qr}' from jsonb_array_elements(:'r'::jsonb->'canales') e), 'canales');
select pg_temp.ok(jsonb_array_length(:'r'::jsonb->'por_dia') between 1 and 2 and jsonb_array_length(:'r'::jsonb->'calor') >= 1, 'por día y calor');
select pg_temp.ok((select sum((e->>'total')::numeric) from jsonb_array_elements(:'r'::jsonb->'equipo') e) = (:'r'::jsonb#>>'{resumen,cobrado}')::numeric
  and :'r'::jsonb#>>'{equipo,0,nombre}' = 'Ana', 'equipo suma lo cobrado');
select pg_temp.ok((select (e->>'ganancia')::numeric = 2 * (:pr1 - 100) from jsonb_array_elements(:'r'::jsonb->'productos') e
  where e->>'unidades' = '2'), 'ganancia con costo');
select pg_temp.ok((select e->'ganancia' = 'null'::jsonb from jsonb_array_elements(:'r'::jsonb->'productos') e where e->>'unidades' = '1'), 'sin costo, sin ganancia');
select pg_temp.ok(not exists (select 1 from jsonb_array_elements(:'r'::jsonb->'sin_vender') e
  where e->>'nombre' in (select nombre from productos where id in (:'p1', :'p2'))), 'vendidos no aparecen en sin vender');
select pg_temp.ok((:'r'::jsonb#>>'{mesas,cuentas}')::int = 1 and (:'r'::jsonb#>>'{mesas,minutos_promedio}')::int = 45
  and (:'r'::jsonb#>>'{mesas,por_mesa,0,numero}')::int = 1, 'mesas');
select pg_temp.ok((:'r'::jsonb#>>'{clientes,nuevos}')::int = 1, 'cliente nuevo del delivery');
-- El período anterior no tiene nada.
select public.reporte_pro(now() - interval '3 days', now() - interval '2 days') as a \gset
select pg_temp.ok((:'a'::jsonb#>>'{resumen,cobrado}')::numeric = 0 and :'a'::jsonb#>>'{resumen,ticket_promedio}' is null, 'período vacío');

-- Permisos: plan básico no, otro local no ve lo de este, anon no puede.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
select pg_temp.ok(pg_temp.falla_con($q$ select public.reporte_pro(now() - interval '1 day', now()) $q$, 'sin_permiso'), 'básico no');
select pg_temp.ok(pg_temp.falla_con($q$ select public.reporte_pro(now(), now() - interval '1 day') $q$, 'sin_permiso'), 'básico no (fechas)');
reset role;
set role anon;
select pg_temp.ok(pg_temp.falla_con($q$ select public.reporte_pro(now() - interval '1 day', now()) $q$, 'permission denied'), 'anon no');
reset role;
select 'reportes_pro OK' as resultado;
