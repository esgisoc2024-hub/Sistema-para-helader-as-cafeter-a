-- Límites contra abuso: código del equipo, código más largo para locales nuevos y llamado al mozo desde el QR.
-- Corre sola sobre todas las migraciones:
--   psql -d prueba -f supabase/tests/stub_supabase.sql -f supabase/migrations/<todas, en orden> -f supabase/tests/limites.sql
\set ON_ERROR_STOP 1
create function pg_temp.falla(q text) returns boolean language plpgsql as $f$
begin execute q; return false; exception when others then return true; end $f$;
create function pg_temp.falla_con(q text, msg text) returns boolean language plpgsql as $f$
begin execute q; return false; exception when others then return sqlerrm like '%' || msg || '%'; end $f$;

insert into auth.users values
  ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000c1'), ('00000000-0000-0000-0000-0000000000c2'),
  ('00000000-0000-0000-0000-0000000000c3'), ('00000000-0000-0000-0000-0000000000c4');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select public.crear_negocio('Local A', 'Dueña A', true, null, 'basico', 'heladeria') is not null as a_creado;
reset role;

-- Los locales nuevos reciben un código de 10 caracteres.
select length(codigo_equipo) = 10 as codigo_nuevo_de_10 from negocios where nombre = 'Local A';
select codigo_equipo as codigo_a from negocios where nombre = 'Local A' \gset

-- Una cuenta que prueba códigos inexistentes: los primeros 5 devuelven null (no es error) y quedan anotados.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select public.unirse_a_negocio('ZZZZZZ', 'Intruso') is null as intento_1_devuelve_null;
select public.unirse_a_negocio('YYYYYY', 'Intruso') is null as intento_2_devuelve_null;
select public.unirse_a_negocio('XXXXXX', 'Intruso') is null as intento_3_devuelve_null;
select public.unirse_a_negocio('WWWWWW', 'Intruso') is null as intento_4_devuelve_null;
select public.unirse_a_negocio('VVVVVV', 'Intruso') is null as intento_5_devuelve_null;
reset role;
select count(*) = 5 as cinco_intentos_anotados from union_intentos where usuario_id = '00000000-0000-0000-0000-0000000000c1';

-- El sexto se bloquea, incluso con el código correcto.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select pg_temp.falla_con('select public.unirse_a_negocio(''ZZZZZZ'', ''Intruso'')', 'demasiados_intentos') as sexto_se_bloquea;
select pg_temp.falla_con(format('select public.unirse_a_negocio(%L, ''Intruso'')', :'codigo_a'), 'demasiados_intentos') as bloqueada_aun_con_el_codigo_correcto;
reset role;
select not exists (select 1 from usuarios where id = '00000000-0000-0000-0000-0000000000c1') as la_bloqueada_no_entro;

-- Otra cuenta con el código correcto entra como mozo, sin importar los intentos ajenos.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
select public.unirse_a_negocio(lower(:'codigo_a'), 'Mozo Nuevo') is not null as otra_cuenta_entra;
reset role;
select rol = 'mozo' as entra_como_mozo from usuarios where id = '00000000-0000-0000-0000-0000000000c2';

-- Cuenta que ya pertenece a un local: el error de siempre.
set role authenticated;
select pg_temp.falla_con(format('select public.unirse_a_negocio(%L, ''X'')', :'codigo_a'), 'ya_tiene_negocio') as ya_tiene_negocio;
reset role;

-- Límite global: 300 intentos fallidos en 10 minutos bloquean a todas las cuentas sin local.
insert into union_intentos (usuario_id) select '00000000-0000-0000-0000-0000000000c3' from generate_series(1, 300);
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c4', false);
select pg_temp.falla_con('select public.unirse_a_negocio(''ZZZZZZ'', ''X'')', 'demasiados_intentos') as limite_global;
reset role;
-- Pasado el tiempo, el límite se libera.
update union_intentos set intentado_at = now() - interval '20 minutes';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c4', false);
select public.unirse_a_negocio('ZZZZZZ', 'X') is null as libera_con_el_tiempo;
reset role;

-- La tabla de intentos no es accesible desde la API.
set role authenticated;
select pg_temp.falla('select * from union_intentos') as intentos_no_se_leen;
reset role;
set role anon;
select pg_temp.falla('select * from union_intentos') as intentos_no_se_leen_anon;
select pg_temp.falla($$select public.unirse_a_negocio('X', 'Y')$$) as anonimo_no_se_une;
reset role;

-- Llamar al mozo desde el QR (anónimo): dos llamados seguidos cuentan como uno solo.
select codigo as mesa from mesas where negocio_id = (select id from negocios where nombre = 'Local A') order by numero limit 1 \gset
update mesas set llamado_at = null where codigo = :'mesa';
set role anon;
select public.llamar_desde_mesa(:'mesa', 'mozo');
reset role;
select llamado_at is not null as llamado_registrado from mesas where codigo = :'mesa';
select llamado_at as primer_llamado from mesas where codigo = :'mesa' \gset
set role anon;
select public.llamar_desde_mesa(:'mesa', 'mozo');
reset role;
select llamado_at = :'primer_llamado'::timestamptz as llamado_seguido_se_ignora from mesas where codigo = :'mesa';
update mesas set llamado_at = now() - interval '1 minute' where codigo = :'mesa';
set role anon;
select public.llamar_desde_mesa(:'mesa', 'mozo');
reset role;
select llamado_at > now() - interval '5 seconds' as pasados_15s_vuelve_a_llamar from mesas where codigo = :'mesa';
set role anon;
select pg_temp.falla_con($$select public.llamar_desde_mesa('x', 'otro')$$, 'motivo_invalido') as motivo_invalido;
reset role;

select 'LIMITES OK' as resultado;
