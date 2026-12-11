-- Recomendá Mesa Match: código por local, cargar el código, premios al pagar y permisos.
--   psql -d prueba -f supabase/tests/stub_supabase.sql -f supabase/migrations/<todas, en orden> -f supabase/tests/recomendaciones.sql
\set ON_ERROR_STOP 1
create function pg_temp.error(q text) returns text language plpgsql as $f$
begin execute q; return null; exception when others then return sqlerrm; end $f$;

insert into auth.users values ('00000000-0000-0000-0000-0000000000f1'), ('00000000-0000-0000-0000-0000000000f2'),
  ('00000000-0000-0000-0000-0000000000f3'), ('00000000-0000-0000-0000-0000000000f4');
insert into administradores values ('00000000-0000-0000-0000-0000000000f4');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f1';
select public.crear_negocio('Café Viejo', 'Ana', false) as viejo \gset
select (public.mi_recomendacion()->>'codigo') as cod_viejo \gset
select :'cod_viejo' ~ '^MM[0-9A-F]{6}$' as codigo_ok;
select pg_temp.error(format($q$ select public.usar_codigo_recomendacion('%s') $q$, :'cod_viejo')) like '%codigo_recomendacion_propio%' as no_se_recomienda_solo;

set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f2';
select public.crear_negocio('Pizzería Nueva', 'Leo', false) as nueva \gset
select pg_temp.error($q$ select public.usar_codigo_recomendacion('MMXXXXXX') $q$) like '%codigo_recomendacion_invalido%' as codigo_malo;
select public.usar_codigo_recomendacion(lower(:'cod_viejo'))->>'local' = 'Café Viejo' as usa_codigo;
select pg_temp.error(format($q$ select public.usar_codigo_recomendacion('%s') $q$, :'cod_viejo')) like '%ya_tiene_recomendacion%' as una_sola_vez;
select (public.mi_recomendacion()->>'recomendado_por') = 'Café Viejo' and not (public.mi_recomendacion()->>'puede_cargar_codigo')::boolean as nueva_ve_quien;
-- No puede cambiarse a mano
select pg_temp.error(format($q$ update negocios set recomendado_por = null where id = '%s' $q$, :'nueva')) is not null as no_edita_columna;

-- El viejo ve a quién recomendó (sin datos)
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f1';
select jsonb_array_length(public.mi_recomendacion()->'recomendados') = 1
   and public.mi_recomendacion()->'recomendados'->0->>'nombre' = 'Pizzería Nueva'
   and not (public.mi_recomendacion()->'recomendados'->0->>'paga')::boolean as viejo_ve_recomendado;
select pg_temp.error($q$ select public.admin_recomendaciones() $q$) like '%sin_permiso%' as duenio_no_ve_admin;
select pg_temp.error($q$ select * from recomendacion_premios $q$) is not null as tabla_cerrada;

-- Un empleado no puede
reset role;
select codigo_equipo as cod_eq from negocios where id = :'viejo' \gset
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f3';
select public.unirse_a_negocio(:'cod_eq', 'Mozo') is not null;
select pg_temp.error($q$ select public.mi_recomendacion() $q$) like '%sin_permiso%' as mozo_no;

-- Admin: sin pago todavía no hay premios
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f4';
select jsonb_array_length(r->'recomendaciones') = 1 and jsonb_array_length(r->'premios') = 0 as admin_sin_premios
  from public.admin_recomendaciones() r;
-- La nueva paga su primer mes: aparecen los dos premios (10% y 40%), una sola vez
reset role;
update negocios set mp_estado = 'authorized', estado = 'activo', mp_preapproval_id = 'pre-1' where id = :'nueva';
set role authenticated;
select jsonb_array_length(r->'premios') = 2 as dos_premios from public.admin_recomendaciones() r;
select jsonb_array_length(r->'premios') = 2 as no_repite from public.admin_recomendaciones() r;
reset role;
select string_agg(tipo || ':' || porcentaje || ':' || (beneficiario_id = :'viejo'), ',' order by tipo) = 'nuevo:10:false,recomendo:40:true' as premios_ok
  from recomendacion_premios;
select id as premio from recomendacion_premios where tipo = 'nuevo' \gset
select public.premio_para_aplicar(:'premio')->>'preapproval' = 'pre-1' as para_aplicar_ok;
set role authenticated;
select pg_temp.error(format($q$ select public.premio_para_aplicar('%s') $q$, :'premio')) is not null as premio_para_aplicar_cerrado;
select public.admin_descartar_premio(:'premio');
select pg_temp.error(format($q$ select public.admin_descartar_premio('%s') $q$, :'premio')) like '%premio_invalido%' as no_descarta_dos;
-- Después de pagar, ya no se puede cargar un código
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f2';
set role anon;
select pg_temp.error($q$ select public.mi_recomendacion() $q$) is not null as anon_no;
reset role;
select 'RECOMENDACIONES OK' as resultado;
