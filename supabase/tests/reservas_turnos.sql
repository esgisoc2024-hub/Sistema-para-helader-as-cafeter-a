-- Módulo 3: turnos con lugar (ocupación pública), turnos de 2 horas y confirmación por WhatsApp.
\set ON_ERROR_STOP 1
create function pg_temp.ok(c boolean, que text) returns void language plpgsql as $f$
begin if c is not true then raise exception 'FALLÓ: %', que; end if; end $f$;
create function pg_temp.falla_con(q text, msg text) returns boolean language plpgsql as $f$
begin execute q; return false; exception when others then return sqlerrm like '%' || msg || '%'; end $f$;

insert into auth.users values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000b1');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select public.crear_negocio('Café Luna', 'Ana', false, '11 5555-1234', 'premium', 'cafeteria') as neg \gset

-- Turnos cada 2 horas: 20:00 y 22:00.
insert into reservas_config (negocio_id, activa, dias, franjas, intervalo_min, duracion_min, capacidad_turno)
  values (:'neg', true, '{0,1,2,3,4,5,6}', '[{"desde":"20:00","hasta":"22:00"}]', 120, 120, 20);
select pg_temp.ok(pg_temp.falla_con($$update reservas_config set intervalo_min = 45$$, 'intervalo_min'), 'intervalo raro rechazado');

-- Reservas de mañana: 12 personas a las 20:00, 6 a las 22:00, 4 canceladas a las 22:00.
select (current_date + 1)::text as manana \gset
insert into reservas (negocio_id, inicio, personas, nombre, telefono) values
  (:'neg', (:'manana' || ' 20:00-03')::timestamptz, 8, 'Juan Pérez', '1155550000'),
  (:'neg', (:'manana' || ' 20:00-03')::timestamptz, 4, 'Ana', null),
  (:'neg', (:'manana' || ' 22:00-03')::timestamptz, 6, 'Luis', null);
insert into reservas (negocio_id, inicio, personas, nombre, estado) values
  (:'neg', (:'manana' || ' 22:00-03')::timestamptz, 4, 'Cancelado', 'cancelada');

-- Confirmación enviada: el personal la marca.
update reservas set confirmacion_enviada_at = now() where nombre = 'Juan Pérez';
select pg_temp.ok((select confirmacion_enviada_at is not null from reservas where nombre = 'Juan Pérez'), 'marca confirmación');

-- Ocupación pública (sin login): solo horario y personas.
set role anon;
select pg_temp.ok(jsonb_array_length(public.reservas_ocupacion('cafe-luna', :'manana'::date)) = 2, 'dos horarios ocupados');
select pg_temp.ok((public.reservas_ocupacion('cafe-luna', :'manana'::date)->0->>'personas')::int = 12, '12 personas a las 20');
select pg_temp.ok((public.reservas_ocupacion('cafe-luna', :'manana'::date)->1->>'personas')::int = 6, 'canceladas no cuentan');
select pg_temp.ok(not (public.reservas_ocupacion('cafe-luna', :'manana'::date)::text ~ 'Juan|1155550000'), 'sin nombres ni teléfonos');
select pg_temp.ok(public.reservas_ocupacion('no-existe', :'manana'::date) = '[]', 'local inexistente');
select pg_temp.ok((public.reservas_local('cafe-luna')->>'capacidad_turno')::int = 20
  and (public.reservas_local('cafe-luna')->>'duracion_min')::int = 120, 'reservas_local trae capacidad y duración');
select pg_temp.ok(pg_temp.falla_con($$select * from reservas$$, 'permission denied'), 'anon no ve la agenda');

-- Sin capacidad cargada no se publica la ocupación.
reset role;
update reservas_config set capacidad_turno = null where negocio_id = :'neg';
set role anon;
select pg_temp.ok(public.reservas_ocupacion('cafe-luna', :'manana'::date) = '[]', 'sin capacidad no muestra ocupación');
-- Reservas apagadas tampoco.
reset role;
update reservas_config set capacidad_turno = 20, activa = false where negocio_id = :'neg';
set role anon;
select pg_temp.ok(public.reservas_ocupacion('cafe-luna', :'manana'::date) = '[]', 'apagadas no muestra ocupación');
reset role;
select 'RESERVAS TURNOS OK' as resultado;
