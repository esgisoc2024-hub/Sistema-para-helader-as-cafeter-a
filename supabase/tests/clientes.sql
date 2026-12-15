-- Módulo 5: lista de clientes (Club + mostrador + reservas) unida por WhatsApp, cumpleaños y permisos.
\set ON_ERROR_STOP 1
create function pg_temp.ok(c boolean, que text) returns void language plpgsql as $f$
begin if c is not true then raise exception 'FALLÓ: %', que; end if; end $f$;
create function pg_temp.falla_con(q text, msg text) returns boolean language plpgsql as $f$
begin execute q; return false; exception when others then return sqlerrm like '%' || msg || '%'; end $f$;

insert into auth.users values ('00000000-0000-0000-0000-0000000000c1'), ('00000000-0000-0000-0000-0000000000c2');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select public.crear_negocio('Café Luna', 'Ana', true, null, 'premium', 'cafeteria') as neg \gset
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
select public.crear_negocio('Heladería Sol', 'Beto', true, null, 'basico', 'heladeria') as neg_b \gset
reset role;
select codigo as mesa from mesas where negocio_id = :'neg' and numero = 1 \gset

-- Clave: mismo WhatsApp escrito distinto = misma persona.
select pg_temp.ok(public.clientes_clave('+54 9 11 2345-6789', null) = '1123456789', 'clave con +54 9');
select pg_temp.ok(public.clientes_clave('011 2345 6789', null) = '1123456789', 'clave con 0');
select pg_temp.ok(public.clientes_clave(null, ' Sofi@Mail.com ') = 'mail:sofi@mail.com', 'clave por email');
select pg_temp.ok(public.clientes_clave('123', null) is null, 'teléfono corto no sirve');

-- Sofía se suma al Club con cumpleaños desde la carta (sin login).
set role anon; reset request.jwt.claim.sub;
select public.club_unirse(:'mesa', 'Sofía', '+5491123456789', null, true, 14, 12) as token \gset
select pg_temp.ok(pg_temp.falla_con('select * from clientes_datos', 'permission denied'), 'anon no ve datos');
-- Cumpleaños imposible: se suma igual, sin cumpleaños.
select public.club_unirse(:'mesa', 'Leo', null, 'leo@mail.com', false, 31, 2) as token_leo \gset
-- La versión vieja (5 datos) sigue andando.
select public.club_unirse(:'mesa', 'Caro', '1199998888', null, true) is not null as vieja \gset
reset role;
select pg_temp.ok(:'vieja'::boolean, 'club_unirse viejo anda');
select pg_temp.ok((select count(*) from clientes_datos where negocio_id = :'neg') = 1, 'solo un cumpleaños guardado');

-- Sofía también compró en mostrador (dos veces) y reservó; Juan solo compró; una venta cancelada no cuenta.
insert into cuentas (id, negocio_id) values
  ('00000000-0000-0000-0000-00000000aa01', :'neg'), ('00000000-0000-0000-0000-00000000aa02', :'neg'),
  ('00000000-0000-0000-0000-00000000aa03', :'neg'), ('00000000-0000-0000-0000-00000000aa04', :'neg');
insert into pedidos (negocio_id, cuenta_id, numero_mesa, origen, numero_ticket, estado, total, cliente_nombre, cliente_telefono, creado_at) values
  (:'neg', '00000000-0000-0000-0000-00000000aa01', 0, 'mostrador', 1, 'entregado', 5000, 'Sofi', '1123456789', now() - interval '40 days'),
  (:'neg', '00000000-0000-0000-0000-00000000aa02', 0, 'mostrador', 2, 'entregado', 7000, 'Sofi', '1123456789', now() - interval '2 days'),
  (:'neg', '00000000-0000-0000-0000-00000000aa03', 0, 'mostrador', 3, 'entregado', 3000, 'Juan', '1155550000', now() - interval '45 days'),
  (:'neg', '00000000-0000-0000-0000-00000000aa04', 0, 'mostrador', 4, 'cancelado', 99000, 'Juan', '1155550000', now());
-- (reservas viejas: se apaga el control de "no en el pasado" solo para cargarlas)
set session_replication_role = replica;
insert into reservas (negocio_id, inicio, personas, nombre, telefono, estado) values
  (:'neg', now() - interval '10 days', 2, 'Sofía M', '11 2345 6789', 'asistio'),
  (:'neg', now() - interval '5 days', 2, 'Sin contacto', null, 'asistio'),
  (:'neg', now() + interval '1 day', 4, 'Cancelada', '1144443333', 'cancelada');
set session_replication_role = origin;

-- La dueña del local PRO ve la lista unida.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select public.clientes_lista() as lista \gset
select pg_temp.ok(jsonb_array_length(:'lista'::jsonb) = 4, 'Sofía, Leo, Caro y Juan (sin cancelada ni sin contacto)');
select pg_temp.ok((select (c->>'visitas')::int = 3 and (c->>'gasto')::numeric = 12000
    and c->'origenes' @> '["club","mostrador","reservas"]' and (c->>'cumple_dia')::int = 14 and (c->>'cumple_mes')::int = 12
    and (c->>'socio')::boolean and (c->>'promos')::boolean
  from jsonb_array_elements(:'lista'::jsonb) c where c->>'clave' = '1123456789'), 'Sofía unida: 2 compras + 1 reserva, cumple 14/12');
select pg_temp.ok((select (c->>'gasto')::numeric = 3000 and (c->>'visitas')::int = 1 and not (c->>'socio')::boolean
  from jsonb_array_elements(:'lista'::jsonb) c where c->>'clave' = '1155550000'), 'Juan: la cancelada no suma');
select pg_temp.ok((select c->>'cumple_dia' is null from jsonb_array_elements(:'lista'::jsonb) c where c->>'clave' = 'mail:leo@mail.com'), 'Leo sin cumpleaños');

-- Cargar y borrar cumpleaños desde la ficha.
select public.clientes_guardar_cumple('1155550000', 3, 5);
select pg_temp.ok((select (c->>'cumple_mes')::int = 5 from jsonb_array_elements(public.clientes_lista()) c where c->>'clave' = '1155550000'), 'cumple de Juan guardado');
select pg_temp.ok(pg_temp.falla_con($$select public.clientes_guardar_cumple('1155550000', 30, 2)$$, 'cumple_invalido'), '30 de febrero no');
select pg_temp.ok(pg_temp.falla_con($$select public.clientes_guardar_cumple('1155550000', 3, null)$$, 'cumple_invalido'), 'falta el mes');
select public.clientes_guardar_cumple('1155550000', null, null);
select pg_temp.ok((select c->>'cumple_mes' is null from jsonb_array_elements(public.clientes_lista()) c where c->>'clave' = '1155550000'), 'cumple borrado');
select pg_temp.ok(pg_temp.falla_con('select * from clientes_datos', 'permission denied'), 'la tabla no se lee directo');

-- El local Básico no tiene Clientes y no ve los del otro local.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
select pg_temp.ok(pg_temp.falla_con('select public.clientes_lista()', 'sin_permiso'), 'básico sin clientes');
select pg_temp.ok(pg_temp.falla_con($$select public.clientes_guardar_cumple('1123456789', 1, 1)$$, 'sin_permiso'), 'básico no guarda');
set role anon; reset request.jwt.claim.sub;
select pg_temp.ok(pg_temp.falla_con('select public.clientes_lista()', 'permission denied'), 'anon no lista');
reset role;
select 'CLIENTES OK' as resultado;
