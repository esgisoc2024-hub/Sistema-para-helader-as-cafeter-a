-- Mostrador completo: pago en dos medios y transferencia, descuento y cupón del Club, para llevar / delivery,
-- lo más vendido, caja abierta en Premium y "salió" del delivery.
--   psql -d prueba -f supabase/tests/stub_supabase.sql -f supabase/migrations/<todas, en orden> -f supabase/tests/mostrador_completo.sql
\set ON_ERROR_STOP 1
create function pg_temp.falla(q text) returns boolean language plpgsql as $f$
begin execute q; return false; exception when others then return true; end $f$;
create function pg_temp.error(q text) returns text language plpgsql as $f$
begin execute q; return null; exception when others then return sqlerrm; end $f$;

insert into auth.users values ('00000000-0000-0000-0000-0000000000e1'), ('00000000-0000-0000-0000-0000000000e2'), ('00000000-0000-0000-0000-0000000000e3');
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e1';
select public.crear_negocio('Pizzería Prueba', 'Gise', true) as neg \gset
select codigo_equipo as cod from negocios \gset
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e2';
select public.unirse_a_negocio(:'cod', 'Cajero Leo') is not null;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e3';
select public.crear_negocio('Otro Local', 'Otro', false) is not null;

reset role;
select id as medialunas from productos where nombre = 'Medialunas x2' and negocio_id = :'neg' \gset
select precio as pm from productos where id = :'medialunas' \gset

-- Básico: no usa caja, vende sin abrirla. Carta trae los datos nuevos.
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e2';
select (c->>'usa_caja')::boolean = false and (c->>'club')::boolean = false and jsonb_typeof(c->'mas_vendidos') = 'array' as carta_basico_ok
  from public.carta_mostrador() c;

-- 1) Dos medios: 3 medialunas (3 x pm), parte efectivo y resto transferencia, para llevar con nombre
select public.cobrar_mostrador(jsonb_build_array(jsonb_build_object('producto_id', :'medialunas', 'cantidad', 3)),
  jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'monto', 1000), jsonb_build_object('medio', 'transferencia', 'monto', 3 * :pm - 1000)),
  false, 'llevar', '{"nombre":"Caro"}') as v1 \gset
select (:'v1'::jsonb->>'ticket')::int = 1 and (:'v1'::jsonb->>'total')::numeric = 3 * :pm as v1_ok;
select count(*) = 2 and sum(monto) = 3 * :pm and bool_or(medio = 'transferencia') as dos_pagos
  from pagos where cuenta_id = (select cuenta_id from pedidos where id = (:'v1'::jsonb->>'pedido')::uuid);
select entrega = 'llevar' and cliente_nombre = 'Caro' and estado = 'entregado' as llevar_ok from pedidos where id = (:'v1'::jsonb->>'pedido')::uuid;

-- 2) Descuento de 10% (redondeado) con motivo
select public.cobrar_mostrador(jsonb_build_array(jsonb_build_object('producto_id', :'medialunas', 'cantidad', 1)),
  jsonb_build_array(jsonb_build_object('medio', 'qr', 'monto', :pm - 240)), true, 'aca', null, 240, '10% amigo') as v2 \gset
select descuento = 240 and total = :pm - 240 and descuento_motivo = '10% amigo' and estado = 'nuevo' as descuento_ok
  from pedidos where id = (:'v2'::jsonb->>'pedido')::uuid;

-- 3) Delivery: necesita nombre, teléfono y dirección; sin barra queda "listo" para salir
select pg_temp.falla(format($q$ select public.cobrar_mostrador('[{"producto_id":"%s"}]', '[{"medio":"efectivo","monto":%s}]', false, 'delivery', '{"nombre":"Juan"}') $q$, :'medialunas', :pm)) as delivery_sin_datos_falla;
select public.cobrar_mostrador(jsonb_build_array(jsonb_build_object('producto_id', :'medialunas', 'cantidad', 1)),
  jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'monto', :pm)), false, 'delivery',
  '{"nombre":"Juan","telefono":"11 5555-1234","direccion":"Av. Rivadavia 100"}') as v3 \gset
select estado = 'listo' and cliente_telefono = '1155551234' and cliente_direccion = 'Av. Rivadavia 100' as delivery_ok
  from pedidos where id = (:'v3'::jsonb->>'pedido')::uuid;
select public.marcar_salio((:'v3'::jsonb->>'pedido')::uuid);
select salio_at is not null and estado = 'listo' as salio_ok from pedidos where id = (:'v3'::jsonb->>'pedido')::uuid;
select pg_temp.falla(format($q$ select public.marcar_salio('%s') $q$, (:'v2'::jsonb->>'pedido'))) as salio_solo_delivery;

-- Errores: no suman, medio repetido, medio inválido, 3 medios, descuento mayor al total, cupón sin Club
select pg_temp.error(format($q$ select public.cobrar_mostrador('[{"producto_id":"%s"}]', '[{"medio":"efectivo","monto":1}]') $q$, :'medialunas')) like 'pagos_no_suman%' as no_suman_falla;
select pg_temp.falla(format($q$ select public.cobrar_mostrador('[{"producto_id":"%s"}]', '[{"medio":"qr","monto":1},{"medio":"qr","monto":%s}]') $q$, :'medialunas', :pm - 1)) as repetido_falla;
select pg_temp.falla(format($q$ select public.cobrar_mostrador('[{"producto_id":"%s"}]', '[{"medio":"fiado","monto":%s}]') $q$, :'medialunas', :pm)) as fiado_falla;
select pg_temp.falla(format($q$ select public.cobrar_mostrador('[{"producto_id":"%s"}]', '[{"medio":"qr","monto":1},{"medio":"tarjeta","monto":1},{"medio":"efectivo","monto":%s}]') $q$, :'medialunas', :pm - 2)) as tres_medios_falla;
select pg_temp.falla(format($q$ select public.cobrar_mostrador('[{"producto_id":"%s"}]', '[]', true, 'aca', null, %s) $q$, :'medialunas', :pm + 1)) as descuento_grande_falla;
select pg_temp.falla(format($q$ select public.cobrar_mostrador('[{"producto_id":"%s"}]', '[{"medio":"qr","monto":%s}]', true, 'aca', null, 0, null, 'X') $q$, :'medialunas', :pm)) as cupon_sin_club_falla;
select count(*) = 4 as fallidos_no_dejan_rastro from pagos;
-- Descuento total: no hay pago
select (public.cobrar_mostrador(jsonb_build_array(jsonb_build_object('producto_id', :'medialunas', 'cantidad', 1)), '[]', false, 'aca', null, :pm, 'Cortesía')->>'total')::numeric = 0 as gratis_ok;

-- Lo más vendido
select (public.carta_mostrador()->'mas_vendidos'->>0)::uuid = :'medialunas' as mas_vendidos_ok;

-- Otro local no ve nada
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e3';
select count(*) = 0 as otro_local_no_ve from pedidos;
select pg_temp.falla(format($q$ select public.marcar_salio('%s') $q$, (:'v3'::jsonb->>'pedido'))) as otro_local_no_marca;
set role anon; reset request.jwt.claim.sub;
select pg_temp.falla($q$ select public.cobrar_mostrador('[]', '[]') $q$) as anon_no_cobra;
select pg_temp.falla($q$ select public.club_revisar_cupon('X') $q$) as anon_no_revisa;
select pg_temp.falla($q$ select public.abrir_caja_mostrador(0) $q$) as anon_no_abre;

-- Premium: sin caja abierta no se vende; el cajero la abre desde el mostrador
reset role;
update negocios set plan = 'premium' where id = :'neg';
select (public.club_config_de(:'neg')).promo_codigo as promo \gset
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e2';
select (c->>'usa_caja')::boolean and not (c->>'caja_abierta')::boolean and (c->>'club')::boolean as carta_premium_ok from public.carta_mostrador() c;
select pg_temp.error(format($q$ select public.cobrar_mostrador('[{"producto_id":"%s"}]', '[{"medio":"qr","monto":%s}]') $q$, :'medialunas', :pm)) like 'caja_cerrada%' as sin_caja_falla;
select pg_temp.falla($q$ select public.abrir_caja(1000) $q$) as cajero_no_usa_abrir_caja_del_duenio;
select public.abrir_caja_mostrador(1000) is not null as cajero_abre_caja;
select pg_temp.falla($q$ select public.abrir_caja_mostrador(1000) $q$) as no_abre_dos;

-- Cupón del Club: revisar no lo gasta; canjear queda en la venta y en club_canjes
select (public.club_revisar_cupon(lower(:'promo'))->>'ok')::boolean as revisar_ok;
select (public.club_revisar_cupon('NOEXISTE')->>'ok')::boolean = false as revisar_malo;
reset role; select count(*) = 0 as revisar_no_canjea from club_canjes; set role authenticated;
select public.cobrar_mostrador(jsonb_build_array(jsonb_build_object('producto_id', :'medialunas', 'cantidad', 2)),
  jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'monto', 2 * :pm - 600), jsonb_build_object('medio', 'tarjeta', 'monto', 500)),
  true, 'aca', null, 100, null, :'promo') as v5 \gset
select descuento = 100 and descuento_motivo = 'Cupón ' || :'promo' as cupon_en_venta from pedidos where id = (:'v5'::jsonb->>'pedido')::uuid;
reset role; select count(*) = 1 as canje_registrado from club_canjes where tipo = 'promo'; set role authenticated;
-- Un cupón inválido tira toda la venta para atrás
select pg_temp.falla(format($q$ select public.cobrar_mostrador('[{"producto_id":"%s"}]', '[{"medio":"qr","monto":%s}]', true, 'aca', null, 0, null, 'PREMIO-ZZZZZZ') $q$, :'medialunas', :pm)) as premio_inexistente_falla;

-- La caja: la venta con dos medios suma bien y cuenta como una sola
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e1';
select (r->'ventas'->>'efectivo')::numeric = 2 * :pm - 600 and (r->'ventas'->>'tarjeta')::numeric = 500
       and (r->>'mesas_cobradas')::int = 1 and (r->>'efectivo_esperado')::numeric = 1000 + 2 * :pm - 600 as caja_ok
  from public.resumen_caja() r;
-- La venta vieja (pantalla anterior) sigue andando
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e2';
select (public.venta_mostrador(jsonb_build_array(jsonb_build_object('producto_id', :'medialunas', 'cantidad', 1)), 'efectivo', false)->>'total')::numeric = :pm as venta_vieja_ok;
-- Reporte con transferencia
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e1';
select (r->'por_medio'->>'transferencia')::numeric = 3 * :pm - 1000 as reporte_transferencia
  from public.reporte(now() - interval '1 hour', now() + interval '1 hour') r;

reset role;
select 'MOSTRADOR COMPLETO OK' as resultado;
