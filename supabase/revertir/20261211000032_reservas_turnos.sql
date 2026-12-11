-- Vuelve atrás 20261211000032_reservas_turnos.sql.
-- OJO: antes de achicar los turnos, los locales con turnos de 90 o 120 minutos pasan a 60.
update public.reservas_config set intervalo_min = 60 where intervalo_min in (90, 120);
alter table public.reservas_config drop constraint if exists reservas_config_intervalo_min_check;
alter table public.reservas_config add constraint reservas_config_intervalo_min_check check (intervalo_min in (15, 30, 60));
alter table public.reservas drop column if exists confirmacion_enviada_at;
drop function if exists public.reservas_ocupacion(text, date);
-- reservas_local queda con los dos datos extra (capacidad y duración): no molestan a la versión anterior de la página.
