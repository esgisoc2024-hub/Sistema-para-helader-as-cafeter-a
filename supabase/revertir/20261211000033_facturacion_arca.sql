-- Vuelve atrás la migración 20261211000033_facturacion_arca.sql.
-- OJO: borra las facturas guardadas en Mesa Match (en ARCA siguen existiendo) y las claves de ARCA de los locales.
delete from vault.secrets where id in (select clave_id from public.fiscal_config where clave_id is not null);
drop table if exists public.facturas;
drop table if exists public.arca_tokens;
drop trigger if exists fiscal_borrar_clave on public.fiscal_config;
drop table if exists public.fiscal_config;
drop function if exists public.tg_fiscal_borrar_clave();
drop function if exists public.guardar_datos_fiscales(text, text, text, int, text, text, date, text);
drop function if exists public.cuit_valido(text);
drop function if exists public.arca_guardar_clave(uuid, text, text);
drop function if exists public.arca_clave(uuid);
drop function if exists public.arca_total_cuenta(uuid);
drop function if exists public.datos_fiscales();
drop function if exists public.facturacion_disponible(uuid);
