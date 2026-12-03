-- Rubro elegido al crear la cuenta: queda guardado, carga la carta de ejemplo de ese rubro y se puede pedir de ella.
-- Corre sola sobre todas las migraciones:
--   psql -d prueba -f supabase/tests/stub_supabase.sql -f supabase/migrations/<todas, en orden> -f supabase/tests/rubros.sql
\set ON_ERROR_STOP 1
create function pg_temp.falla(q text) returns boolean language plpgsql as $f$
begin execute q; return false; exception when others then return true; end $f$;

insert into auth.users
select ('00000000-0000-0000-0000-0000000000' || lpad(to_hex(n), 2, '0'))::uuid from generate_series(1, 12) n;

-- Un local por rubro, todos con carta de ejemplo
set role authenticated;
do $$
declare r text; n int := 0;
begin
  foreach r in array array['heladeria', 'cafeteria', 'restaurante', 'bar', 'pizzeria', 'hamburgueseria', 'brunch'] loop
    n := n + 1;
    perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000' || lpad(to_hex(n), 2, '0'), false);
    perform public.crear_negocio('Local ' || r, 'Dueño', true, null, 'basico', r);
  end loop;
end $$;
reset role;

-- Cada local guardó su rubro y tiene categorías, productos y 8 mesas
select count(*) = 7 and count(distinct rubro) = 7 and bool_and(nombre = 'Local ' || rubro) as rubro_guardado from negocios;
select bool_and(cats > 1 and prods > 4 and mesas = 8) as cartas_cargadas from (
  select n.rubro,
    (select count(*) from categorias c where c.negocio_id = n.id) cats,
    (select count(*) from productos p where p.negocio_id = n.id) prods,
    (select count(*) from mesas m where m.negocio_id = n.id) mesas
  from negocios n) t;
-- Cada carta tiene lo suyo y no la de helados
select exists (select 1 from productos p join negocios n on n.id = p.negocio_id where n.rubro = 'heladeria' and p.nombre = 'Cucurucho') as heladeria_igual_que_siempre;
select exists (select 1 from productos p join negocios n on n.id = p.negocio_id where n.rubro = 'pizzeria' and p.nombre = 'Pizza mitad y mitad') as pizzeria_ok;
select exists (select 1 from opciones o join negocios n on n.id = o.negocio_id where n.rubro = 'restaurante' and o.nombre = 'A punto') as restaurante_ok;
select not exists (select 1 from productos p join negocios n on n.id = p.negocio_id where n.rubro <> 'heladeria' and p.nombre = 'Cucurucho') as sin_helados_ajenos;
-- Toda opción obligatoria apunta a una lista con opciones (si no, el producto quedaría oculto)
select bool_and((select count(*) from opciones o where o.grupo_id = pg.grupo_id) >= pg.minimo) as listas_completas from producto_grupos pg;

-- Sin rubro, o con uno que no existe, queda como heladería
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000009';
select public.crear_negocio('Viejo', 'Ana', false) is not null;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select public.crear_negocio('Raro', 'Beto', false, null, null, 'ferreteria') is not null;
reset role;
select bool_and(rubro = 'heladeria') as por_defecto_heladeria from negocios where nombre in ('Viejo', 'Raro');

-- El dueño puede cambiar su rubro, pero solo a uno válido
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000009';
update negocios set rubro = 'bar' where nombre = 'Viejo';
select pg_temp.falla($q$ update negocios set rubro = 'ferreteria' $q$) as rubro_invalido_falla;
reset role;
select rubro = 'bar' as rubro_cambiado from negocios where nombre = 'Viejo';

-- Un cliente pide una pizza mitad y mitad grande desde el QR de la pizzería: 9500 + 3500
select m.codigo as mesa from mesas m join negocios n on n.id = m.negocio_id where n.rubro = 'pizzeria' and m.numero = 1 \gset
select p.id as pizza from productos p join negocios n on n.id = p.negocio_id where n.rubro = 'pizzeria' and p.nombre = 'Pizza mitad y mitad' \gset
select o.id as grande from opciones o join negocios n on n.id = o.negocio_id where n.rubro = 'pizzeria' and o.nombre = 'Grande (8 porciones)' \gset
select o.id as muzza from opciones o join negocios n on n.id = o.negocio_id where n.rubro = 'pizzeria' and o.nombre = 'Muzzarella' \gset
select o.id as fuga from opciones o join negocios n on n.id = o.negocio_id where n.rubro = 'pizzeria' and o.nombre = 'Fugazzeta' \gset
set role anon; reset request.jwt.claim.sub;
select public.carta_mesa(:'mesa')::text like '%Pizza mitad y mitad%' as carta_qr_ok;
select public.crear_pedido(:'mesa', jsonb_build_array(jsonb_build_object('producto_id', :'pizza', 'cantidad', 1,
  'opciones', jsonb_build_array(:'grande', :'muzza', :'fuga')))) is not null as pedido_ok;
select (public.estado_mesa(:'mesa')->>'total')::numeric = 13000 as total_ok;
-- Con un solo gusto no alcanza: la mitad y mitad pide dos
select pg_temp.falla(format($q$ select public.crear_pedido(%L, '[{"producto_id":"%s","opciones":["%s","%s"]}]') $q$, :'mesa', :'pizza', :'grande', :'muzza')) as un_gusto_falla;
reset role;

select 'RUBROS OK' as resultado;

-- Fotos de la carta de ejemplo: cada producto de ejemplo sale con su foto, de cualquier rubro
-- (las empanadas y el budín de limón todavía no tienen foto de ejemplo)
select bool_and(case when p.nombre in ('Empanada de carne', 'Empanada de jamón y queso', 'Docena de empanadas', 'Budín de limón')
                     then p.foto_url is null else p.foto_url like '/carta-ejemplo/%.webp' end) as todas_con_foto
from productos p join negocios n on n.id = p.negocio_id where n.nombre like 'Local %';
select public.foto_ejemplo('heladeria', 'Negroni') is null and public.foto_ejemplo('bar', 'Negroni') = '/carta-ejemplo/negroni.webp'
  as foto_solo_del_rubro;
