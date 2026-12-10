-- Plano del salón: sectores del dueño, lugar y forma de cada mesa, números libres y aislamiento entre locales.
-- Corre sola sobre todas las migraciones:
--   psql -d prueba -f supabase/tests/stub_supabase.sql -f supabase/migrations/<todas, en orden> -f supabase/tests/plano.sql
\set ON_ERROR_STOP 1
create function pg_temp.ok(c boolean, que text) returns void language plpgsql as $f$
begin if c is not true then raise exception 'FALLÓ: %', que; end if; end $f$;
create function pg_temp.falla_con(q text, msg text) returns boolean language plpgsql as $f$
begin execute q; return false; exception when others then return sqlerrm like '%' || msg || '%'; end $f$;

insert into auth.users values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000b1'),
  ('00000000-0000-0000-0000-0000000000a2');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select public.crear_negocio('Resto Uno', 'Ana', true, null, 'basico', 'restaurante') as neg \gset
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select public.crear_negocio('Resto Dos', 'Beto', true, null, 'basico', 'restaurante') as neg_b \gset
insert into sectores (negocio_id, nombre) values (:'neg_b', 'Patio de Beto') returning id as sec_b \gset

-- La dueña crea dos sectores y ubica mesas.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
insert into sectores (negocio_id, nombre, orden) values (:'neg', 'Salón', 0) returning id as salon \gset
insert into sectores (negocio_id, nombre, orden) values (:'neg', 'Vereda y jardín', 1) returning id as vereda \gset
select pg_temp.ok((select count(*) from sectores) = 2, 'la dueña ve solo sus sectores');

update mesas set sector_id = :'salon', pos_x = 3, pos_y = 2, forma = 'redonda', nombre = 'Ventana' where numero = 1;
select pg_temp.ok((select forma = 'redonda' and pos_x = 3 and nombre = 'Ventana' from mesas where numero = 1), 'mesa ubicada');

-- Números libres: 100 y 101 aunque no sigan a los demás; repetido no.
insert into mesas (negocio_id, numero, sector_id, pos_x, pos_y) values (:'neg', 100, :'vereda', 0, 0), (:'neg', 101, :'vereda', 1, 0);
select pg_temp.ok((select count(*) from mesas where numero in (100, 101)) = 2, 'números libres');
select pg_temp.ok(pg_temp.falla_con(format('insert into mesas (negocio_id, numero) values (%L, 100)', :'neg'), 'duplicate'), 'número repetido');

-- Fuera de la grilla o forma rara: no.
select pg_temp.ok(pg_temp.falla_con('update mesas set pos_x = 40 where numero = 1', 'check'), 'x fuera de la grilla');
select pg_temp.ok(pg_temp.falla_con('update mesas set forma = ''triangular'' where numero = 1', 'check'), 'forma inválida');

-- No puede usar el sector de otro local.
reset role;
select pg_temp.ok(pg_temp.falla_con(format('update mesas set sector_id = %L where negocio_id = %L and numero = 2', :'sec_b', :'neg'), 'sector_invalido'), 'sector ajeno');
set role authenticated;

-- Borrar un sector deja sus mesas sin sector (no las borra).
delete from sectores where id = :'vereda';
select pg_temp.ok((select count(*) from mesas where numero in (100, 101) and sector_id is null) = 2, 'mesas quedan sin sector');

-- Un mozo ve los sectores pero no los crea.
reset role;
select codigo_equipo as cod from negocios where id = :'neg' \gset
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
select public.unirse_a_negocio(:'cod', 'Mozo Leo') is not null;
select pg_temp.ok((select count(*) from sectores) = 1, 'mozo ve los sectores');
select pg_temp.ok(pg_temp.falla_con(format('insert into sectores (negocio_id, nombre) values (%L, ''Terraza'')', :'neg'), 'row-level security'), 'mozo no crea sectores');
delete from sectores;
select pg_temp.ok((select count(*) from sectores) = 1, 'mozo no borra sectores');
reset role;

select 'plano OK' as resultado;
