-- Módulo 5: clientes con segmentos (plan PRO = 'premium' en la base).
-- Une en una sola lista a los socios del Club, las ventas de mostrador con WhatsApp y las reservas,
-- usando el WhatsApp (o el email si no hay WhatsApp) para saber que es la misma persona.
-- Suma el cumpleaños (día y mes, opcional) al sumarse al Club o desde la ficha del cliente.
-- Aditiva: no cambia tablas existentes. Para volver atrás: supabase/revertir/20261211000035_clientes.sql

-- ¿El local tiene "Clientes"? Solo PRO y al día.
create or replace function public.clientes_disponible(p_negocio uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.plan_vigente(p_negocio) = 'premium'
     and public.situacion_local(p_negocio) not in ('vencida', 'suspendido')
$$;

-- Clave para reconocer a la misma persona: los últimos 10 números del WhatsApp
-- (sin +54, sin el 9 ni el 0 de adelante). Sin WhatsApp, el email.
create or replace function public.clientes_clave(p_telefono text, p_email text) returns text
language sql immutable as $$
  select case
    when length(regexp_replace(coalesce(p_telefono, ''), '[^0-9]', '', 'g')) >= 8
      then right(regexp_replace(regexp_replace(regexp_replace(coalesce(p_telefono, ''), '[^0-9]', '', 'g'), '^54', ''), '^[90]', ''), 10)
    when nullif(trim(coalesce(p_email, '')), '') is not null then 'mail:' || lower(trim(p_email))
  end
$$;

-- Datos que agrega el local sobre un cliente (por ahora, el cumpleaños). Solo se tocan con las funciones de abajo.
create table if not exists public.clientes_datos (
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  clave text not null check (length(clave) between 8 and 130),
  cumple_dia smallint check (cumple_dia between 1 and 31),
  cumple_mes smallint check (cumple_mes between 1 and 12),
  actualizado_at timestamptz not null default now(),
  primary key (negocio_id, clave),
  check ((cumple_dia is null) = (cumple_mes is null))
);
alter table public.clientes_datos enable row level security;
revoke all on public.clientes_datos from anon, authenticated;

-- Lista de clientes del local, para el dueño o encargado.
create or replace function public.clientes_lista() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_neg uuid := public.mi_negocio();
begin
  if v_neg is null or not public.puede_administrar() then raise exception 'sin_permiso'; end if;
  if not public.clientes_disponible(v_neg) then raise exception 'plan_sin_clientes'; end if;
  return coalesce((
    with fuentes as (
      select public.clientes_clave(s.telefono, s.email) clave, s.nombre, s.telefono, s.email,
             s.visitas, 0::numeric gasto, s.creado_at primera, coalesce(s.ultima_visita, s.creado_at) ultima,
             'club'::text origen, true socio, (s.acepta_promos and s.baja_at is null) promos,
             (s.baja_at is not null) baja, coalesce(s.ultima_visita, s.creado_at) fecha
        from club_socios s where s.negocio_id = v_neg
      union all
      select public.clientes_clave(p.cliente_telefono, null), max(p.cliente_nombre), max(p.cliente_telefono), null,
             count(distinct p.cuenta_id)::int, sum(p.total), min(p.creado_at), max(p.creado_at),
             'mostrador', false, false, false, max(p.creado_at)
        from pedidos p
       where p.negocio_id = v_neg and p.cliente_telefono is not null and p.estado <> 'cancelado'
       group by 1
      union all
      select public.clientes_clave(r.telefono, r.email), r.nombre, r.telefono, r.email,
             (r.estado = 'asistio')::int, 0, r.inicio, case when r.estado = 'asistio' then r.inicio end,
             'reservas', false, false, false, r.inicio
        from reservas r
       where r.negocio_id = v_neg and r.estado <> 'cancelada' and (r.telefono is not null or r.email is not null)
    ), juntos as (
      select f.clave,
             (array_agg(f.nombre order by f.fecha desc nulls last))[1] nombre,
             (array_agg(f.telefono order by f.fecha desc nulls last) filter (where f.telefono is not null))[1] telefono,
             (array_agg(f.email order by f.fecha desc nulls last) filter (where f.email is not null))[1] email,
             sum(f.visitas)::int visitas, sum(f.gasto) gasto, min(f.primera) primera, max(f.ultima) ultima,
             array_agg(distinct f.origen) origenes, bool_or(f.socio) socio, bool_or(f.promos) promos,
             bool_or(f.baja) and not bool_or(f.promos) baja
        from fuentes f where f.clave is not null group by f.clave
    )
    select jsonb_agg(jsonb_build_object(
             'clave', j.clave, 'nombre', j.nombre, 'telefono', j.telefono, 'email', j.email,
             'visitas', j.visitas, 'gasto', j.gasto, 'primera', j.primera, 'ultima', j.ultima,
             'origenes', to_jsonb(j.origenes), 'socio', j.socio, 'promos', j.promos, 'baja', j.baja,
             'cumple_dia', d.cumple_dia, 'cumple_mes', d.cumple_mes)
           order by j.ultima desc nulls last)
      from juntos j left join clientes_datos d on d.negocio_id = v_neg and d.clave = j.clave
  ), '[]'::jsonb);
end $$;

-- Guardar o borrar el cumpleaños desde la ficha (día y mes; null y null lo borra).
create or replace function public.clientes_guardar_cumple(p_clave text, p_dia int, p_mes int) returns void
language plpgsql security definer set search_path = public as $$
declare v_neg uuid := public.mi_negocio();
begin
  if v_neg is null or not public.puede_administrar() or not public.clientes_disponible(v_neg) then raise exception 'sin_permiso'; end if;
  if p_clave is null or length(p_clave) not between 8 and 130 then raise exception 'cliente_invalido'; end if;
  if (p_dia is null) <> (p_mes is null) or (p_dia is not null and (p_mes not between 1 and 12 or p_dia not between 1 and 31
      or not (make_date(2024, p_mes, 1) + (p_dia - 1)) < (make_date(2024, p_mes, 1) + interval '1 month'))) then
    raise exception 'cumple_invalido';
  end if;
  insert into clientes_datos (negocio_id, clave, cumple_dia, cumple_mes) values (v_neg, p_clave, p_dia, p_mes)
  on conflict (negocio_id, clave) do update set cumple_dia = excluded.cumple_dia, cumple_mes = excluded.cumple_mes, actualizado_at = now();
end $$;

-- Sumarse al Club con cumpleaños (opcional). La función de 5 datos sigue igual para la carta vieja.
create or replace function public.club_unirse(p_codigo text, p_nombre text, p_telefono text, p_email text, p_acepta boolean,
  p_cumple_dia int, p_cumple_mes int)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_token uuid; v_neg uuid; s club_socios; v_clave text;
begin
  v_token := public.club_unirse(p_codigo, p_nombre, p_telefono, p_email, p_acepta);
  if p_cumple_dia is not null and p_cumple_mes is not null
     and p_cumple_mes between 1 and 12 and p_cumple_dia between 1 and 31
     and (make_date(2024, p_cumple_mes, 1) + (p_cumple_dia - 1)) < (make_date(2024, p_cumple_mes, 1) + interval '1 month') then
    select * into s from club_socios where token = v_token;
    v_clave := public.clientes_clave(s.telefono, s.email);
    if v_clave is not null then
      insert into clientes_datos (negocio_id, clave, cumple_dia, cumple_mes) values (s.negocio_id, v_clave, p_cumple_dia, p_cumple_mes)
      on conflict (negocio_id, clave) do update set cumple_dia = excluded.cumple_dia, cumple_mes = excluded.cumple_mes, actualizado_at = now();
    end if;
  end if;
  return v_token;
end $$;

revoke execute on function public.clientes_disponible(uuid) from public, anon, authenticated;
revoke execute on function public.clientes_clave(text, text) from public, anon;
revoke execute on function public.clientes_lista(), public.clientes_guardar_cumple(text, int, int) from public, anon;
revoke execute on function public.club_unirse(text, text, text, text, boolean, int, int) from public;
grant execute on function public.clientes_lista(), public.clientes_guardar_cumple(text, int, int) to authenticated;
grant execute on function public.club_unirse(text, text, text, text, boolean, int, int) to anon, authenticated;
