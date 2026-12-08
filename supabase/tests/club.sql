-- Club del local: ejemplo por rubro, alta desde la mesa, sellos, panel del dueño (solo Premium), cupones y premios.
-- Corre sola sobre todas las migraciones:
--   psql -d prueba -f supabase/tests/stub_supabase.sql -f supabase/migrations/<todas, en orden> -f supabase/tests/club.sql
\set ON_ERROR_STOP 1
create function pg_temp.ok(c boolean, que text) returns void language plpgsql as $f$
begin if c is not true then raise exception 'FALLÓ: %', que; end if; end $f$;
create function pg_temp.falla_con(q text, msg text) returns boolean language plpgsql as $f$
begin execute q; return false; exception when others then return sqlerrm like '%' || msg || '%'; end $f$;

insert into auth.users values ('00000000-0000-0000-0000-0000000000e1'), ('00000000-0000-0000-0000-0000000000e2');

-- Una cafetería Premium (en prueba con Premium) y una heladería Básica.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', false);
select public.crear_negocio('Café Luna', 'Ana', true, null, 'premium', 'cafeteria') as neg \gset
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e2', false);
select public.crear_negocio('Heladería Sol', 'Beto', true, null, 'basico', 'heladeria') as neg_b \gset
reset role;
select codigo as mesa from mesas where negocio_id = :'neg' and numero = 1 \gset
select codigo as mesa_b from mesas where negocio_id = :'neg_b' and numero = 1 \gset

-- Sin guardar nada, el club trae el ejemplo del rubro.
set role anon; reset request.jwt.claim.sub;
select pg_temp.ok(public.club_de_mesa(:'mesa')->>'titulo' = 'Club Café Luna', 'titulo de ejemplo');
select pg_temp.ok(public.club_de_mesa(:'mesa')->>'premio' = 'Un café con medialuna gratis', 'premio de cafetería');
-- El local Básico no tiene club.
select pg_temp.ok(public.club_de_mesa(:'mesa_b') is null, 'basico sin club');
select pg_temp.ok(pg_temp.falla_con(format('select public.club_unirse(%L, ''X'', ''1123456789'', null, true)', :'mesa_b'), 'club_no_disponible'), 'basico no suma socios');

-- Alta: hace falta un contacto válido.
select pg_temp.ok(pg_temp.falla_con(format('select public.club_unirse(%L, ''Sofi'', null, null, true)', :'mesa'), 'falta_contacto'), 'falta contacto');
select pg_temp.ok(pg_temp.falla_con(format('select public.club_unirse(%L, ''Sofi'', null, ''no-es-mail'', true)', :'mesa'), 'email_invalido'), 'email invalido');
select public.club_unirse(:'mesa', 'Sofía', '11 2345-6789', 'Sofi@Mail.com', true) as token \gset
-- Volver a sumarse con el mismo WhatsApp devuelve la misma tarjeta.
select pg_temp.ok(public.club_unirse(:'mesa', 'Sofi', '1123456789', null, false) = :'token'::uuid, 'misma tarjeta');
select pg_temp.ok((public.club_tarjeta(:'token')->>'sellos')::int = 0, 'arranca sin sellos');
select pg_temp.ok(public.club_tarjeta(:'token')->'promo'->>'codigo' = 'VOLVE2X1', 've la promo vigente');

-- Sin pedido en la mesa no suma sello.
select pg_temp.ok(not (public.club_visita(:'token', :'mesa')->>'sumado')::boolean, 'sin pedido no suma');
reset role;
with m as (select * from mesas where codigo = :'mesa'),
     c as (insert into cuentas (negocio_id, mesa_id) select negocio_id, id from m returning id)
insert into pedidos (negocio_id, mesa_id, cuenta_id, numero_mesa, total)
select m.negocio_id, m.id, c.id, m.numero, 1000 from m, c;
set role anon;
select pg_temp.ok((public.club_visita(:'token', :'mesa')->>'sumado')::boolean, 'con pedido suma');
select pg_temp.ok(not (public.club_visita(:'token', :'mesa')->>'sumado')::boolean, 'uno por dia');
select pg_temp.ok((public.club_tarjeta(:'token')->>'sellos')::int = 1, 'un sello');
-- La mesa de otro local no le sirve.
select pg_temp.ok(pg_temp.falla_con(format('select public.club_visita(%L, %L)', :'token', :'mesa_b'), 'mesa_invalida'), 'mesa de otro local');
-- Un anónimo no ve el panel.
select pg_temp.ok(pg_temp.falla_con('select public.club_panel()', 'permission denied'), 'anon sin panel');
select pg_temp.ok(pg_temp.falla_con('select count(*) from club_socios', 'permission denied'), 'anon no lee socios');
reset role;

-- El dueño Premium ve el panel y guarda su club.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', false);
select pg_temp.ok(not (public.club_panel()->>'guardado')::boolean, 'todavia sin guardar');
select pg_temp.ok(jsonb_array_length(public.club_panel()->'socios') = 1, 'un socio');
select public.club_guardar(public.club_panel()->'config' || '{"sellos_meta": 3, "premio": "Una torta", "promo_codigo": "vuelve10"}');
select pg_temp.ok((public.club_panel()->>'guardado')::boolean and public.club_panel()->'config'->>'promo_codigo' = 'VUELVE10', 'guardado');

-- Cupón de la promo y premio de la tarjeta.
select pg_temp.ok((public.club_validar('vuelve10')->>'ok')::boolean, 'cupon valido');
select pg_temp.ok(public.club_validar('NOEXISTE')->>'motivo' = 'no_existe', 'cupon inexistente');
reset role;
select codigo as cod_socio from club_socios where token = :'token' \gset
update club_socios set sellos = 3 where token = :'token';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', false);
select pg_temp.ok((public.club_validar('premio-' || :'cod_socio')->>'ok')::boolean, 'premio canjeado');
select pg_temp.ok(public.club_validar('PREMIO-' || :'cod_socio')->>'motivo' = 'incompleta', 'premio no se repite');
select pg_temp.ok((public.club_panel()->>'volvieron_30d')::int = 1 and (public.club_panel()->>'premios_30d')::int = 1, 'contadores');

-- Envío de emails: solo a quien no viene hace los días pedidos, y no se repite enseguida.
select pg_temp.ok(jsonb_array_length(public.club_preparar_envio(15)->'socios') = 0, 'vino hoy: no se le manda');
reset role;
update club_socios set ultima_visita = now() - interval '20 days' where token = :'token';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', false);
select pg_temp.ok(public.club_preparar_envio(15)->'socios'->0->>'email' = 'sofi@mail.com', 'se le manda');
select pg_temp.ok(jsonb_array_length(public.club_preparar_envio(15)->'socios') = 0, 'no se repite');

-- El dueño del local Básico no entra al club.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e2', false);
select pg_temp.ok(pg_temp.falla_con('select public.club_panel()', 'sin_permiso'), 'basico sin panel');
reset role;

-- Baja de promos: deja de recibir.
set role anon;
select public.club_baja(:'token');
select pg_temp.ok(not (public.club_tarjeta(:'token')->>'recibe_promos')::boolean, 'baja');
reset role;

select 'CLUB OK' as resultado;
