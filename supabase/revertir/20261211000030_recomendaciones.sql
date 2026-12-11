-- Vuelve atrás la migración 20261211000030_recomendaciones.sql.
-- OJO: borra los códigos de recomendación, quién recomendó a quién y el registro de premios (las devoluciones
-- ya hechas en Mercado Pago no se deshacen).
drop function if exists public.usar_codigo_recomendacion(text);
drop function if exists public.mi_recomendacion();
drop function if exists public.admin_recomendaciones();
drop function if exists public.admin_descartar_premio(uuid);
drop function if exists public.premio_para_aplicar(uuid);
drop function if exists public.premio_marcar_aplicado(uuid, text, text, numeric);
drop function if exists public.recomendacion_generar_premios();
drop table if exists public.recomendacion_premios;
alter table public.negocios drop constraint if exists negocios_no_se_recomienda_solo;
drop index if exists public.negocios_codigo_recomendacion;
drop index if exists public.negocios_recomendado_por;
alter table public.negocios drop column if exists codigo_recomendacion, drop column if exists recomendado_por,
  drop column if exists recomendado_at;
drop function if exists public.nuevo_codigo_recomendacion();
