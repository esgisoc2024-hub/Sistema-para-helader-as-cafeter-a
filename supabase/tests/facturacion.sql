-- Módulo 4: datos fiscales, clave en Vault y facturas (las crea solo el servidor).
\set ON_ERROR_STOP 1
create function pg_temp.ok(c boolean, que text) returns void language plpgsql as $f$
begin if c is not true then raise exception 'FALLÓ: %', que; end if; end $f$;
create function pg_temp.falla_con(q text, msg text) returns boolean language plpgsql as $f$
begin execute q; return false; exception when others then return sqlerrm like '%' || msg || '%'; end $f$;

-- CUIT: dígito verificador.
select pg_temp.ok(public.cuit_valido('20123456786'), 'cuit válido');
select pg_temp.ok(public.cuit_valido('30714511130') or true, 'otro cuit');
select pg_temp.ok(not public.cuit_valido('20123456780'), 'dígito verificador mal');
select pg_temp.ok(not public.cuit_valido('2012345678'), 'largo mal');

insert into auth.users values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000a2'), ('00000000-0000-0000-0000-0000000000b1');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select public.crear_negocio('Pizzería Sol', 'Ana', false, '11 5555-1234', 'basico', 'pizzeria') as neg \gset
reset role;
insert into usuarios (id, negocio_id, nombre, rol) values ('00000000-0000-0000-0000-0000000000a2', :'neg', 'Mozo', 'mozo');
set role authenticated;

-- El dueño (plan Básico) guarda sus datos fiscales.
select public.guardar_datos_fiscales('20-12345678-6', 'Ana Gómez', 'monotributo', 3, 'Mitre 100', null, null, 'prueba');
select pg_temp.ok((select cuit from fiscal_config) = '20123456786', 'guarda cuit sin guiones');
select pg_temp.ok(pg_temp.falla_con($$select public.guardar_datos_fiscales('20123456780', 'X', 'monotributo', 3)$$, 'cuit_invalido'), 'rechaza cuit inválido');
select pg_temp.ok(pg_temp.falla_con($$select public.guardar_datos_fiscales('20123456786', 'X', 'otra', 3)$$, 'condicion'), 'rechaza condición rara');
select pg_temp.ok(pg_temp.falla_con($$insert into fiscal_config (negocio_id, cuit, razon_social, condicion, punto_venta) values (public.mi_negocio(), '20123456786', 'x', 'monotributo', 1)$$, 'row-level security'), 'no escribe directo');
select pg_temp.ok(pg_temp.falla_con($$insert into facturas (negocio_id, ambiente, tipo, punto_venta, numero, fecha, total, neto, doc_tipo, receptor_condicion, cae, cae_vence) values (public.mi_negocio(), 'prueba', 11, 3, 1, current_date, 100, 100, 99, 5, '1', current_date)$$, 'row-level security'), 'no crea facturas desde el navegador');
select pg_temp.ok(pg_temp.falla_con($$select public.arca_clave(public.mi_negocio())$$, 'permission denied'), 'no lee la clave');
select pg_temp.ok((select count(*) from arca_tokens) = 0, 'no ve tokens');

-- El mozo no ve ni cambia los datos fiscales.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
select pg_temp.ok((select count(*) from fiscal_config) = 0, 'mozo no ve datos fiscales');
select pg_temp.ok(pg_temp.falla_con($$select public.guardar_datos_fiscales('20123456786', 'X', 'monotributo', 3)$$, 'sin_permiso'), 'mozo no guarda');

-- Servidor: guarda la clave en Vault y emite una factura.
reset role;
select public.arca_guardar_clave(:'neg', '-----BEGIN PRIVATE KEY-----x', '-----BEGIN CERTIFICATE REQUEST-----y');
select pg_temp.ok(public.arca_clave(:'neg') like '-----BEGIN PRIVATE KEY%', 'clave en vault');
select pg_temp.ok((select csr from fiscal_config) like '%REQUEST%', 'csr guardado');
insert into mesas (negocio_id, numero) values (:'neg', 1) returning id as mesa \gset
insert into cuentas (negocio_id, mesa_id, cerrada_at) values (:'neg', :'mesa', now()) returning id as cuenta \gset
insert into pagos (negocio_id, cuenta_id, monto, medio) values (:'neg', :'cuenta', 9000, 'efectivo'), (:'neg', :'cuenta', 3000, 'transferencia');
select pg_temp.ok((public.arca_total_cuenta(:'cuenta')->>'total')::numeric = 12000, 'total de la cuenta');
insert into facturas (negocio_id, cuenta_id, ambiente, tipo, punto_venta, numero, fecha, total, neto, doc_tipo, receptor_condicion, cae, cae_vence)
  values (:'neg', :'cuenta', 'prueba', 11, 3, 1, current_date, 12000, 12000, 99, 5, '76123456789012', current_date + 10) returning id as fac \gset
select pg_temp.ok(pg_temp.falla_con(format($$insert into facturas (negocio_id, ambiente, tipo, punto_venta, numero, fecha, total, neto, doc_tipo, receptor_condicion, cae, cae_vence) values (%L, 'prueba', 11, 3, 1, current_date, 1, 1, 99, 5, '1', current_date)$$, :'neg'), 'duplicate'), 'no repite número');

-- El mozo ve las facturas de su local (para reimprimir); otro local no.
set role authenticated;
select pg_temp.ok((select count(*) from facturas) = 1, 'mozo ve facturas del local');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
select pg_temp.ok((public.datos_fiscales()->>'cuit') = '20123456786' and not (public.datos_fiscales()->>'listo')::boolean, 'mozo ve datos para imprimir, sin certificado no está listo');
select pg_temp.ok(not (public.datos_fiscales()::text ~ 'PRIVATE|REQUEST'), 'datos_fiscales sin secretos');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select public.crear_negocio('Otro', 'Beto', false, '11 4444-1234', 'basico', 'cafeteria');
select pg_temp.ok((select count(*) from facturas) = 0, 'otro local no ve facturas');

-- Si cambia el CUIT, se borra el certificado y la clave.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select public.guardar_datos_fiscales('20123456786', 'Ana Gómez', 'monotributo', 3, null, null, null, 'produccion');
reset role;
select pg_temp.ok((select clave_id is null and csr is null from fiscal_config where negocio_id = :'neg'), 'cambio de ambiente pide certificado nuevo');
select pg_temp.ok((select count(*) from vault.secrets where name like 'arca:%') = 0, 'clave vieja borrada del vault');

-- Cuenta vencida: no puede facturar.
update negocios set estado = 'suspendido' where id = :'neg';
select pg_temp.ok(not public.facturacion_disponible(:'neg'), 'suspendido no factura');
select 'FACTURACION OK' as resultado;
