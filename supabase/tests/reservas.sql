-- Reservas: ajustes del local, agenda cargada por el personal, mesa reservada, página pública y aislamiento entre locales.
-- Corre sola sobre todas las migraciones:
--   psql -d prueba -f supabase/tests/stub_supabase.sql -f supabase/migrations/<todas, en orden> -f supabase/tests/reservas.sql
\set ON_ERROR_STOP 1
create function pg_temp.ok(c boolean, que text) returns void language plpgsql as $f$
begin if c is not true then raise exception 'FALLÓ: %', que; end if; end $f$;
create function pg_temp.falla_con(q text, msg text) returns boolean language plpgsql as $f$
begin execute q; return false; exception when others then return sqlerrm like '%' || msg || '%'; end $f$;

insert into auth.users values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000b1'),
  ('00000000-0000-0000-0000-0000000000a2'), ('00000000-0000-0000-0000-0000000000c1');

set role authenticated;
-- Local Premium (en prueba con Premium) y local Básico.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select public.crear_negocio('Café Luna', 'Ana', true, '11 5555-1234', 'premium', 'cafeteria') as neg \gset
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select public.crear_negocio('Bar Básico', 'Ceci', true, null, 'basico', 'bar') as neg_c \gset
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select public.crear_negocio('Resto Dos', 'Beto', true, null, 'premium', 'restaurante') as neg_b \gset

-- Dirección pública: cada local tiene la suya, armada con el nombre.
reset role;
select pg_temp.ok((select subdominio from negocios where id = :'neg') = 'cafe-luna', 'dirección armada con el nombre');
set role authenticated;

-- ── Ajustes ──
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select pg_temp.ok(public.reservas_disponible(:'neg'), 'Premium puede usar reservas');
insert into reservas_config (negocio_id, activa, dias, franjas, capacidad_turno, max_personas)
  values (:'neg', true, '{4,5,6}', '[{"desde":"20:00","hasta":"23:30"}]', 40, 8);
select pg_temp.ok(pg_temp.falla_con($$update reservas_config set franjas = '[{"desde":"23:00","hasta":"20:00"}]'$$, 'reservas_config_franjas'),
  'franja al revés rechazada');
select pg_temp.ok(pg_temp.falla_con($$update reservas_config set franjas = '[{"desde":"25:00","hasta":"26:00"}]'$$, 'reservas_config_franjas'),
  'hora inválida rechazada');

-- El local Básico no puede prender reservas.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select pg_temp.ok(not public.reservas_disponible(:'neg_c'), 'Básico no tiene reservas');
select pg_temp.ok(pg_temp.falla_con(format($$insert into reservas_config (negocio_id, activa) values (%L, true)$$, :'neg_c'), 'row-level security'),
  'Básico no puede guardar ajustes');
select pg_temp.ok(pg_temp.falla_con(format($$insert into reservas (negocio_id, inicio, personas, nombre) values (%L, now() + interval '1 day', 2, 'X')$$, :'neg_c'), 'row-level security'),
  'Básico no puede cargar reservas');

-- ── Página pública (sin login) ──
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select pg_temp.ok((public.reservas_local('cafe-luna')->>'disponible')::boolean, 'página pública disponible');
select pg_temp.ok(public.reservas_local('cafe-luna')->>'whatsapp' = '1155551234', 'usa el teléfono del local como WhatsApp');
select pg_temp.ok((public.reservas_local('bar-basico')->>'disponible')::boolean is false, 'Básico: página dice no disponible');
select pg_temp.ok(public.reservas_local('no-existe') is null, 'dirección inexistente');
select pg_temp.ok(pg_temp.falla_con('select * from reservas', 'permission denied'), 'el público no lee reservas');
select pg_temp.ok(pg_temp.falla_con('select * from reservas_config', 'permission denied'), 'el público no lee ajustes');
reset role;
select codigo as cod1 from mesas where negocio_id = :'neg' and numero = 1 \gset
set role anon;
select pg_temp.ok(public.reservas_de_mesa(:'cod1') = 'cafe-luna', 'botón Reservar en la carta');

-- ── Agenda ──
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select id as m1 from mesas where numero = 1 \gset
select id as m2 from mesas where numero = 2 \gset
insert into reservas (negocio_id, inicio, personas, nombre, telefono, mesa_id, origen)
  values (:'neg', date_trunc('hour', now()) + interval '2 days', 4, '  Ana Pérez ', '11 4444-0000', :'m1', 'whatsapp')
  returning id as r1 \gset
select pg_temp.ok((select nombre from reservas where id = :'r1') = 'Ana Pérez', 'carga manual, nombre limpio');
select pg_temp.ok((select creado_por from reservas where id = :'r1') = '00000000-0000-0000-0000-0000000000a1', 'queda quién la cargó');

-- Fecha pasada
select pg_temp.ok(pg_temp.falla_con(format($$insert into reservas (negocio_id, inicio, personas, nombre) values (%L, now() - interval '1 day', 2, 'Viejo')$$, :'neg'),
  'reserva_en_el_pasado'), 'no se carga en el pasado');
-- Recién llegado (hace 20 minutos) sí
insert into reservas (negocio_id, inicio, personas, nombre, origen) values (:'neg', now() - interval '20 minutes', 2, 'Llegó recién', 'presencial');

-- Misma mesa, horario que se pisa: no. Que no se pisa (2 h después): sí. Otra mesa: sí.
select pg_temp.ok(pg_temp.falla_con(format($$insert into reservas (negocio_id, inicio, personas, nombre, mesa_id) values (%L, %L::timestamptz + interval '1 hour', 2, 'Pisa', %L)$$,
  :'neg', (select inicio from reservas where id = :'r1'), :'m1'), 'mesa_ya_reservada'), 'mesa doble rechazada');
insert into reservas (negocio_id, inicio, personas, nombre, mesa_id)
  select :'neg', inicio + interval '2 hours', 2, 'Después', :'m1' from reservas where id = :'r1';
insert into reservas (negocio_id, inicio, personas, nombre, mesa_id)
  select :'neg', inicio, 2, 'Otra mesa', :'m2' from reservas where id = :'r1';
-- Cancelada libera la mesa.
update reservas set estado = 'cancelada' where id = :'r1';
insert into reservas (negocio_id, inicio, personas, nombre, mesa_id)
  select :'neg', inicio, 3, 'Ocupa la liberada', :'m1' from reservas where id = :'r1';

-- Mesa de otro local: no.
reset role;
select id as mb from mesas where negocio_id = :'neg_b' limit 1 \gset
set role authenticated;
select pg_temp.ok(pg_temp.falla_con(format($$insert into reservas (negocio_id, inicio, personas, nombre, mesa_id) values (%L, now() + interval '3 days', 2, 'X', %L)$$, :'neg', :'mb'),
  'mesa_invalida'), 'mesa de otro local rechazada');

-- Estados
update reservas set estado = 'asistio' where nombre = 'Otra mesa';
select pg_temp.ok(pg_temp.falla_con($$update reservas set estado = 'rara' where nombre = 'Otra mesa'$$, 'reservas_estado_check'), 'estado inválido');

-- Mesa reservada desde 30 minutos antes.
insert into reservas (negocio_id, inicio, personas, nombre, mesa_id) values (:'neg', now() + interval '20 minutes', 2, 'Pronto', :'m2');
insert into reservas (negocio_id, inicio, personas, nombre, mesa_id)
  select :'neg', now() + interval '50 minutes', 2, 'Más tarde', id from mesas where numero = 3;
select pg_temp.ok((select count(*) from public.mesas_reservadas()) = 1, 'solo la de dentro de 30 min se marca');
select pg_temp.ok((select mesa_id from public.mesas_reservadas()) = :'m2', 'la mesa correcta');
-- Sin mesa: no marca ninguna.
insert into reservas (negocio_id, inicio, personas, nombre) values (:'neg', now() + interval '10 minutes', 2, 'Sin mesa');
select pg_temp.ok((select count(*) from public.mesas_reservadas()) = 1, 'sin mesa no marca');
-- Marcada "asistió": deja de mostrarse reservada.
update reservas set estado = 'asistio' where nombre = 'Pronto';
select pg_temp.ok((select count(*) from public.mesas_reservadas()) = 0, 'asistió saca la marca');

-- El mozo ve y carga; no borra.
reset role;
insert into usuarios (id, negocio_id, nombre, rol) values ('00000000-0000-0000-0000-0000000000a2', :'neg', 'Mozo', 'mozo');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
select pg_temp.ok((select count(*) from reservas) >= 5, 'el mozo ve la agenda');
insert into reservas (negocio_id, inicio, personas, nombre, origen) values (:'neg', now() + interval '1 day', 6, 'Por teléfono', 'telefono');
delete from reservas where nombre = 'Por teléfono';
select pg_temp.ok((select count(*) from reservas where nombre = 'Por teléfono') = 1, 'el mozo no borra');
select pg_temp.ok(pg_temp.falla_con($$update reservas_config set activa = false$$, 'x') or (select activa from reservas_config), 'el mozo no cambia ajustes');

-- Aislamiento: Beto no ve nada de Café Luna.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select pg_temp.ok((select count(*) from reservas) = 0, 'otro local no ve reservas');
select pg_temp.ok((select count(*) from reservas_config) = 0, 'otro local no ve ajustes');
update reservas set estado = 'cancelada';
reset role;
select pg_temp.ok((select count(*) from reservas where estado = 'cancelada') = 1, 'otro local no cambia reservas');

select 'reservas: todo OK' as resultado;
