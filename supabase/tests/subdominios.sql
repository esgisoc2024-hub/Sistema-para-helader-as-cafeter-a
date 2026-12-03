-- Dirección propia de cada local (nombre-del-local.mesamatch.com).
-- Corre sola sobre todas las migraciones:
--   psql -d prueba -f supabase/tests/stub_supabase.sql -f supabase/migrations/<todas, en orden> -f supabase/tests/subdominios.sql
\set ON_ERROR_STOP 1
create function pg_temp.falla(q text) returns boolean language plpgsql as $f$
begin execute q; return false; exception when others then return true; end $f$;

insert into auth.users
select ('00000000-0000-0000-0000-0000000000' || lpad(to_hex(n), 2, '0'))::uuid from generate_series(1, 6) n;

-- Cuatro locales: dos con el mismo nombre, uno con acentos y uno con un nombre reservado.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
select public.crear_negocio('Resto Nahuel', 'Dueño', true, null, 'basico', 'restaurante');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
select public.crear_negocio('Resto Nahuel', 'Otra', false, null, 'basico', 'restaurante');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', false);
select public.crear_negocio('Heladería Ñandú & Café', 'Dueño', false, null, 'basico', 'heladeria');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000004', false);
select public.crear_negocio('Admin', 'Dueño', false, null, 'basico', 'bar');
reset role;

select array_agg(subdominio order by created_at, subdominio) = array['resto-nahuel', 'resto-nahuel-2', 'heladeria-nandu-cafe', 'admin-2']
  as se_arman_solos from negocios;

-- El dueño la cambia; no puede tomar una ocupada, reservada ni mal escrita.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
select public.subdominio_disponible('resto-nahuel') = false and public.subdominio_disponible('nahuel-centro') = true
  and public.subdominio_disponible('www') = false and public.subdominio_disponible('Mal Nombre') = false as avisa_disponible;
select pg_temp.falla($$ select public.cambiar_subdominio('resto-nahuel') $$) as no_toma_ocupada;
select pg_temp.falla($$ select public.cambiar_subdominio('panel') $$) as no_toma_reservada;
select pg_temp.falla($$ select public.cambiar_subdominio('-hola') $$)
   and pg_temp.falla($$ select public.cambiar_subdominio('ab') $$)
   and pg_temp.falla($$ select public.cambiar_subdominio('con espacio') $$) as no_toma_mal_escrita;
select public.cambiar_subdominio('  Nahuel-Centro ') = 'nahuel-centro' as cambia_la_suya;
-- No la puede cambiar por la columna directo (solo por la función, que valida).
select pg_temp.falla($$ update negocios set subdominio = 'otro-nombre' $$) as no_por_columna;
reset role;
select subdominio = 'nahuel-centro' as quedo_guardada from negocios where id = (select negocio_id from usuarios where id = '00000000-0000-0000-0000-000000000002');

-- Un mozo no la puede cambiar.
insert into usuarios (id, negocio_id, nombre, rol)
select '00000000-0000-0000-0000-000000000005', id, 'Mozo', 'mozo' from negocios where subdominio = 'nahuel-centro';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000005', false);
select pg_temp.falla($$ select public.cambiar_subdominio('del-mozo') $$) as mozo_no_cambia;
reset role;

-- Públicas: cualquiera ve la página del local y a qué dirección va cada QR.
select m.codigo as codigo_mesa from mesas m join negocios n on n.id = m.negocio_id where n.subdominio = 'nahuel-centro' limit 1 \gset
set role anon;
select (public.local_publico('resto-nahuel') ->> 'negocio') = 'Resto Nahuel'
   and jsonb_array_length(public.local_publico('resto-nahuel') -> 'categorias') > 0 as pagina_del_local;
select public.local_publico('no-existe') is null as local_inexistente;
select public.subdominio_de_mesa(:'codigo_mesa') = 'nahuel-centro' and public.subdominio_de_mesa('no-existe') is null
  as qr_viejo_sabe_su_local;
select pg_temp.falla($$ select public.cambiar_subdominio('desde-afuera') $$) as anonimo_no_cambia;
select pg_temp.falla($$ select * from subdominios_reservados $$) as reservados_ocultos;
reset role;
