-- Vuelve atrás la migración 20261211000029_mostrador_completo.sql.
-- OJO: borra las columnas nuevas de pedidos (tipo de entrega, descuento, datos del cliente del delivery).
-- Los pagos en transferencia que ya existan quedan; por eso el control de medios mantiene 'transferencia'.
drop function if exists public.cobrar_mostrador(jsonb, jsonb, boolean, text, jsonb, numeric, text, text);
drop function if exists public.marcar_salio(uuid);
drop function if exists public.club_revisar_cupon(text);
drop function if exists public.club_canjear_en_venta(uuid, text);
drop function if exists public.abrir_caja_mostrador(numeric);
-- usa_caja queda: la usa carta_mostrador, que con claves de más no rompe la pantalla anterior.
-- Si se quiere la versión anterior exacta, volver a correr carta_mostrador de 20261118000012_venta_mostrador.sql
-- y resumen_caja de 20261117000007_premium_caja_libro.sql.
alter table public.pedidos drop constraint if exists pedidos_delivery_datos;
alter table public.pedidos
  drop column if exists entrega, drop column if exists descuento, drop column if exists descuento_motivo,
  drop column if exists cliente_nombre, drop column if exists cliente_telefono, drop column if exists cliente_direccion,
  drop column if exists salio_at;
