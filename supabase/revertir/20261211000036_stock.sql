-- Vuelve atrás 20261211000036_stock.sql. OJO: borra insumos, recetas e historial de stock.
-- Los gastos creados por compras quedan en Cuentas por pagar, y los costos de productos en Precios y márgenes.
-- Antes de correrlo, volver a publicar la versión anterior del sitio.
drop trigger if exists stock_venta on public.items_pedido;
drop trigger if exists stock_anulacion on public.pedidos;
drop function if exists public.stock_compra(uuid, date, jsonb, text);
drop function if exists public.receta_guardar(uuid, jsonb);
drop function if exists public.stock_ajustar(uuid, numeric, boolean, text);
drop function if exists public.stock_permiso();
drop table if exists public.stock_movimientos;
drop table if exists public.recetas;
drop table if exists public.insumos;
drop function if exists public.tg_insumo_costo();
drop function if exists public.tg_stock_anulacion();
drop function if exists public.tg_stock_venta();
drop function if exists public.stock_recalcular_costo(uuid);
drop function if exists public.stock_mover(uuid, numeric, text, uuid, uuid, text, numeric);
drop function if exists public.stock_disponible(uuid);
