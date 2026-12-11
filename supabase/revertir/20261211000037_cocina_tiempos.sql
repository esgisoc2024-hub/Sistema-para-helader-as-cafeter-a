-- Vuelve atrás 20261211000037_cocina_tiempos.sql. Antes, volver a publicar la versión anterior del sitio.
-- OJO: se pierden los tiempos y estaciones cargados en la carta.
drop trigger if exists item_estacion on public.items_pedido;
drop function if exists public.tg_item_estacion();
drop function if exists public.estacion_lista(uuid, text);
drop function if exists public.tiempos_cocina(timestamptz, timestamptz);
alter table public.pedidos drop column if exists minutos_objetivo, drop column if exists estaciones_listas;
alter table public.items_pedido drop column if exists estacion;
alter table public.productos drop column if exists minutos;
alter table public.categorias drop column if exists estacion, drop column if exists minutos;
