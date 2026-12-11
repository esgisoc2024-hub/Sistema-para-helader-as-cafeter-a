-- Vuelve atrás 20261211000031_productos_en_bloque.sql (solo borra las funciones; los productos cargados quedan).
drop function if exists public.importar_carta(jsonb);
drop function if exists public.ajustar_precios(uuid, text, numeric, int);
drop function if exists public.redondear_precio(numeric, int);
