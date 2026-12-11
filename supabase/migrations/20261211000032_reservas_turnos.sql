-- Módulo 3 (reservas): turnos con lugar en el link, y confirmar / recordar por WhatsApp desde la agenda.
-- Sigue todo por WhatsApp + agenda manual (decisión de gi). Solo agrega; no cambia reservas existentes.
-- Para volver atrás: supabase/revertir/20261211000032_reservas_turnos.sql

-- 1) Turnos más largos (ej: 20:00 y 22:00 → cada 2 horas).
alter table public.reservas_config drop constraint if exists reservas_config_intervalo_min_check;
alter table public.reservas_config add constraint reservas_config_intervalo_min_check check (intervalo_min in (15, 30, 60, 90, 120));

-- 2) Cuándo se le mandó al cliente la confirmación por WhatsApp (el recordatorio ya tenía su columna).
alter table public.reservas add column if not exists confirmacion_enviada_at timestamptz;

-- 3) Ocupación pública de un día: solo horario y cantidad de personas (nada de nombres ni teléfonos),
--    para que el link muestre solo los turnos con lugar. Cuenta pendientes, confirmadas y asistió.
create or replace function public.reservas_ocupacion(p_direccion text, p_fecha date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_neg uuid; c reservas_config;
begin
  select id into v_neg from negocios where subdominio = lower(trim(coalesce(p_direccion, '')));
  if v_neg is null then return '[]'::jsonb; end if;
  select * into c from reservas_config where negocio_id = v_neg;
  if c.negocio_id is null or not c.activa or c.capacidad_turno is null or not public.reservas_disponible(v_neg) then
    return '[]'::jsonb;
  end if;
  -- Ventana amplia (el día ± la duración) para contar reservas que se pisan con los primeros y últimos turnos.
  return coalesce((
    select jsonb_agg(jsonb_build_object('inicio', x.inicio, 'personas', x.personas) order by x.inicio)
      from (select r.inicio, sum(r.personas)::int as personas from reservas r
             where r.negocio_id = v_neg and r.estado in ('pendiente', 'confirmada', 'asistio')
               and r.inicio >= (p_fecha::timestamp at time zone 'America/Argentina/Buenos_Aires') - make_interval(mins => c.duracion_min)
               and r.inicio < ((p_fecha + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires') + make_interval(mins => c.duracion_min)
             group by r.inicio) x), '[]'::jsonb);
end $$;
revoke execute on function public.reservas_ocupacion(text, date) from public;
grant execute on function public.reservas_ocupacion(text, date) to anon, authenticated;

-- 4) La página pública también necesita la capacidad y la duración para calcular el lugar.
create or replace function public.reservas_local(p_direccion text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_neg negocios; c reservas_config; v_tel text;
begin
  select * into v_neg from negocios where subdominio = lower(trim(coalesce(p_direccion, '')));
  if not found then return null; end if;
  select * into c from reservas_config where negocio_id = v_neg.id;
  v_tel := regexp_replace(coalesce(nullif(c.whatsapp, ''), v_neg.telefono, ''), '\D', '', 'g');
  if c.negocio_id is null or not c.activa or not public.reservas_disponible(v_neg.id) or length(v_tel) < 8 then
    return jsonb_build_object('disponible', false, 'negocio', v_neg.nombre, 'logo_url', v_neg.logo_url, 'color', v_neg.color);
  end if;
  return jsonb_build_object(
    'disponible', true,
    'negocio', v_neg.nombre,
    'direccion', v_neg.direccion,
    'logo_url', v_neg.logo_url,
    'color', v_neg.color,
    'portada_url', v_neg.portada_url,
    'portada_tipo', v_neg.portada_tipo,
    'whatsapp', v_tel,
    'dias', to_jsonb(c.dias),
    'franjas', c.franjas,
    'intervalo_min', c.intervalo_min,
    'duracion_min', c.duracion_min,
    'capacidad_turno', c.capacidad_turno,
    'min_personas', c.min_personas,
    'max_personas', c.max_personas,
    'anticipacion_min_horas', c.anticipacion_min_horas,
    'anticipacion_max_dias', c.anticipacion_max_dias,
    'mensaje', c.mensaje
  );
end $$;
revoke execute on function public.reservas_local(text) from public;
grant execute on function public.reservas_local(text) to anon, authenticated;
