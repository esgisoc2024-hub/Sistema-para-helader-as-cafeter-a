-- Credenciales de Rappi, PedidosYa, Mercado Pago y Nave: solo el dueño las carga, la clave secreta nunca se lee, cada local ve las suyas.
-- Corre sola sobre todas las migraciones:
--   psql -d prueba -f supabase/tests/stub_supabase.sql -f supabase/migrations/<todas, en orden> -f supabase/tests/integraciones.sql
\set ON_ERROR_STOP 1
create function pg_temp.falla(q text) returns boolean language plpgsql as $f$
begin execute q; return false; exception when others then return true; end $f$;

insert into auth.users values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000b1'), ('00000000-0000-0000-0000-0000000000a2');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select public.crear_negocio('Local A', 'Dueña A', true, null, 'basico', 'heladeria') is not null as a_creado;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select public.crear_negocio('Local B', 'Dueño B', true, null, 'basico', 'cafeteria') is not null as b_creado;
reset role;
-- Un mozo del local A
insert into usuarios (id, negocio_id, rol, nombre)
select '00000000-0000-0000-0000-0000000000a2', negocio_id, 'mozo', 'Mozo A' from usuarios where id = '00000000-0000-0000-0000-0000000000a1';

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select public.mis_integraciones() = '[]'::jsonb as a_arranca_vacio;
select pg_temp.falla($$select public.guardar_integracion('rappi', 'id', '', 'T1')$$) as nueva_sin_secreto_falla;
select pg_temp.falla($$select public.guardar_integracion('uber', 'id', 's', 'T1')$$) as app_invalida_falla;
select pg_temp.falla($$select public.guardar_integracion('rappi', '', 's', 'T1')$$) as sin_id_falla;
select public.guardar_integracion('rappi', ' cli-a ', 'secreto-a', 'T-100');
select public.guardar_integracion('pedidosya', 'py-a', 'py-secreto', 'V-9');
select public.guardar_integracion('mercadopago', 'APP_USR-public', 'APP_USR-token', '');
select public.guardar_integracion('nave', 'nave-id', 'nave-secreto', '20123456789');
select pg_temp.falla($$select public.guardar_integracion('nave', 'id', 's', '')$$) as nave_sin_local_falla;
select jsonb_array_length(public.mis_integraciones()) = 4 as a_tiene_cuatro;
select public.mis_integraciones()::text not like '%secreto%' as secreto_no_vuelve;
select (select x->>'client_id' from jsonb_array_elements(public.mis_integraciones()) x where x->>'app' = 'rappi') = 'cli-a' as recorta_espacios;
-- Actualizar sin secreto mantiene el anterior
select public.guardar_integracion('rappi', 'cli-a2', '', 'T-200');
select pg_temp.falla('select * from integraciones') as tabla_no_se_lee;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
select pg_temp.falla('select public.mis_integraciones()') as mozo_no_ve;
select pg_temp.falla($$select public.guardar_integracion('rappi', 'x', 'y', 'z')$$) as mozo_no_guarda;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select public.mis_integraciones() = '[]'::jsonb as b_no_ve_las_de_a;
select public.borrar_integracion('rappi');
reset role;
-- La clave se guarda cifrada en el Vault: la tabla ya no tiene la columna en claro y solo el servidor puede leerla.
select public.secreto_integracion(i.negocio_id, 'rappi') = 'secreto-a' and i.client_id = 'cli-a2' and i.tienda_id = 'T-200' as secreto_se_mantuvo
from integraciones i where i.app = 'rappi' and i.negocio_id = (select negocio_id from usuarios where id = '00000000-0000-0000-0000-0000000000a1');
select not exists (select 1 from information_schema.columns where table_name = 'integraciones' and column_name = 'client_secret') as sin_columna_en_claro;
select (select count(*) from vault.secrets) = 4 as cuatro_secretos_en_el_vault;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
-- Cambiar la clave la reemplaza (no duplica) y el dueño no puede leerla con la función de servidor.
select public.guardar_integracion('rappi', 'cli-a2', 'secreto-nuevo', 'T-200');
reset role;
select public.secreto_integracion((select negocio_id from usuarios where id = '00000000-0000-0000-0000-0000000000a1'), 'rappi') = 'secreto-nuevo' as secreto_reemplazado;
select (select count(*) from vault.secrets) = 4 as sigue_habiendo_cuatro;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select pg_temp.falla($$select public.secreto_integracion((select negocio_id from usuarios where id = auth.uid()), 'rappi')$$) as duenio_no_lee_el_secreto;
select public.borrar_integracion('rappi');
select jsonb_array_length(public.mis_integraciones()) = 3 as a_borro_rappi;
reset role;
select (select count(*) from vault.secrets) = 3 as al_borrar_se_borra_del_vault;
set role anon;
select pg_temp.falla('select public.mis_integraciones()') as anonimo_no_ve;
reset role;
