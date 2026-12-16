-- Vuelve atrás 20261216000038_reportes_pro.sql. Antes, volver a publicar la versión anterior del sitio.
-- No se pierde ningún dato: la función solo lee.
drop function if exists public.reporte_pro(timestamptz, timestamptz);
