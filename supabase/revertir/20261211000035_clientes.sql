-- Vuelve atrás 20261211000035_clientes.sql. OJO: borra los cumpleaños cargados.
-- Antes de correrlo, volver a publicar la versión anterior del sitio (la carta llama a club_unirse con cumpleaños).
drop function if exists public.club_unirse(text, text, text, text, boolean, int, int);
drop function if exists public.clientes_guardar_cumple(text, int, int);
drop function if exists public.clientes_lista();
drop table if exists public.clientes_datos;
drop function if exists public.clientes_clave(text, text);
drop function if exists public.clientes_disponible(uuid);
