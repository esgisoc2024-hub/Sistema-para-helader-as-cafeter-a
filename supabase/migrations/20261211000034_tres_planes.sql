-- Tres planes: se suma un plan de entrada ("inicial") para locales de mostrador, por debajo de "basico" y "premium".
-- Precios nuevos (finales, por mes): inicial $39.900, basico $69.900, premium $109.900.
-- Valen para las suscripciones nuevas: las de Mercado Pago ya creadas siguen cobrando su monto de siempre.
-- El plan inicial no tiene salón: la carta QR se puede mirar pero no pedir ni llamar al mozo desde la mesa.
-- Todo es aditivo: para volver atrás ver supabase/revertir/tres_planes.sql.

-- ── Precios ──
alter table public.plataforma_config add column if not exists precio_inicial numeric(12, 2) not null default 39900;
alter table public.plataforma_config alter column precio_basico set default 69900;
alter table public.plataforma_config alter column precio_premium set default 109900;
update public.plataforma_config set precio_inicial = 39900, precio_basico = 69900, precio_premium = 109900 where id = 1;

-- ── El plan "inicial" pasa a ser válido ──
alter table public.negocios drop constraint if exists negocios_plan_check;
alter table public.negocios add constraint negocios_plan_check check (plan in ('inicial', 'basico', 'premium'));
alter table public.negocios drop constraint if exists negocios_plan_solicitado_check;
alter table public.negocios add constraint negocios_plan_solicitado_check check (plan_solicitado in ('inicial', 'basico', 'premium'));
alter table public.negocios drop constraint if exists negocios_mp_plan_check;
alter table public.negocios add constraint negocios_mp_plan_check check (mp_plan in ('inicial', 'basico', 'premium'));

-- Plan que puede usar hoy: durante la prueba (y la gracia) se prueba el plan que pidió al registrarse.
create or replace function public.plan_vigente(p_negocio uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when n.plan = 'premium' then 'premium'
    when public.situacion_local(n.id) in ('prueba', 'gracia') and n.estado = 'prueba' and n.plan_solicitado in ('premium', 'inicial')
      then n.plan_solicitado
    when n.plan = 'inicial' then 'inicial'
    else 'basico' end
  from negocios n where n.id = p_negocio
$$;

-- Lo que ve el dueño (y su equipo) sobre su cuenta: igual que antes, con el precio del plan inicial.
create or replace function public.mi_suscripcion() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare n negocios; c plataforma_config; v_pagado date; v_sit text;
begin
  select * into n from negocios where id = public.mi_negocio();
  if not found then raise exception 'sin_negocio'; end if;
  select * into c from plataforma_config where id = 1;
  select pagado_hasta into v_pagado from admin_seguimiento where negocio_id = n.id;
  v_sit := public.situacion_local(n.id);
  return jsonb_build_object(
    'situacion', v_sit,
    'plan', n.plan, 'plan_solicitado', n.plan_solicitado, 'plan_vigente', public.plan_vigente(n.id),
    'prueba_hasta', n.prueba_hasta,
    'dias_restantes', case when n.estado = 'prueba' then n.prueba_hasta - public.hoy_ar() end,
    'gracia_hasta', case when n.estado = 'prueba' then n.prueba_hasta + c.dias_gracia
                         when n.mp_preapproval_id is not null then v_pagado + c.dias_gracia end,
    'pagado_hasta', v_pagado,
    'mp_estado', n.mp_estado, 'mp_plan', n.mp_plan,
    'dias_prueba', c.dias_prueba, 'dias_gracia', c.dias_gracia,
    'precios', jsonb_build_object('inicial', c.precio_inicial, 'basico', c.precio_basico, 'premium', c.precio_premium)
  );
end $$;

-- Lo público: días de prueba y precios (para la página de inicio y el registro).
create or replace function public.config_publica() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('dias_prueba', dias_prueba, 'dias_gracia', dias_gracia,
                            'precios', jsonb_build_object('inicial', precio_inicial, 'basico', precio_basico, 'premium', precio_premium))
  from plataforma_config where id = 1
$$;

-- El dueño pidió suscribirse: se guarda la suscripción pendiente que creó Mercado Pago.
create or replace function public.mp_registrar_suscripcion(p_negocio uuid, p_preapproval text, p_plan text, p_email text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_plan not in ('inicial', 'basico', 'premium') then raise exception 'plan_invalido'; end if;
  update negocios set mp_preapproval_id = p_preapproval, mp_estado = 'pending', mp_plan = p_plan, mp_email = p_email
   where id = p_negocio;
  if not found then raise exception 'local_invalido'; end if;
end $$;

-- Crear el local con su rubro: ahora también se puede pedir el plan inicial.
create or replace function public.crear_negocio(p_nombre text, p_mi_nombre text, p_con_demo boolean default true,
  p_telefono text default null, p_plan_solicitado text default null, p_rubro text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_neg uuid;
  v_rubro text := case when p_rubro in ('heladeria', 'cafeteria', 'restaurante', 'bar', 'pizzeria', 'hamburgueseria', 'brunch')
                       then p_rubro else 'heladeria' end;
begin
  if auth.uid() is null then raise exception 'no_autenticado'; end if;
  if exists (select 1 from usuarios where id = auth.uid()) then raise exception 'ya_tiene_negocio'; end if;
  insert into negocios (nombre, telefono, plan_solicitado, rubro)
  values (trim(p_nombre), nullif(trim(p_telefono), ''),
          case when p_plan_solicitado in ('inicial', 'basico', 'premium') then p_plan_solicitado end, v_rubro)
  returning id into v_neg;
  insert into usuarios (id, negocio_id, nombre, rol) values (auth.uid(), v_neg, trim(p_mi_nombre), 'duenio');
  if p_con_demo then perform public.cargar_carta_ejemplo(v_neg, v_rubro); end if;
  return v_neg;
end $$;

-- ── Carta QR: en el plan inicial es solo para mirar ──
create or replace function public.carta_mesa(p_codigo text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_nombre text; v_neg uuid;
begin
  select n.nombre, n.id into v_nombre, v_neg
  from mesas m join negocios n on n.id = m.negocio_id where m.codigo = p_codigo and m.activa;
  if not found then return null; end if;
  if public.situacion_local(v_neg) in ('suspendido', 'vencida') then
    return jsonb_build_object('suspendido', true, 'negocio', v_nombre);
  end if;
  return public.carta_mesa_interna(p_codigo) || jsonb_build_object('solo_mirar', public.plan_vigente(v_neg) = 'inicial');
end $$;

create or replace function public.crear_pedido(p_codigo text, p_items jsonb, p_origen text default 'qr') returns uuid
language plpgsql security definer set search_path = public as $$
declare v_neg uuid;
begin
  select m.negocio_id into v_neg from mesas m where m.codigo = p_codigo;
  if v_neg is not null and public.situacion_local(v_neg) in ('suspendido', 'vencida') then
    raise exception 'local_suspendido';
  end if;
  if v_neg is not null and public.plan_vigente(v_neg) = 'inicial' then raise exception 'plan_sin_mesas'; end if;
  return public.crear_pedido_interno(p_codigo, p_items, p_origen);
end $$;

-- Llamado al mozo desde el QR (igual que antes; en el plan inicial no hay mozo en la mesa).
create or replace function public.llamar_desde_mesa(p_codigo text, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from mesas m where m.codigo = p_codigo and public.plan_vigente(m.negocio_id) = 'inicial') then
    raise exception 'plan_sin_mesas';
  end if;
  if p_motivo = 'cuenta' then
    update mesas set estado = 'pide_cuenta', llamado_at = coalesce(llamado_at, now())
      where codigo = p_codigo and activa and estado <> 'libre';
  elsif p_motivo = 'mozo' then
    update mesas set llamado_at = now()
      where codigo = p_codigo and activa and (llamado_at is null or llamado_at < now() - interval '15 seconds');
  else
    raise exception 'motivo_invalido';
  end if;
end $$;

-- La administradora carga también el precio del plan de entrada desde /admin.
drop function if exists public.admin_guardar_config(int, int, numeric, numeric, text);
create function public.admin_guardar_config(
  p_dias_prueba int, p_dias_gracia int, p_precio_basico numeric, p_precio_premium numeric, p_email_avisos text,
  p_precio_inicial numeric default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'sin_permiso'; end if;
  update plataforma_config set dias_prueba = p_dias_prueba, dias_gracia = p_dias_gracia,
    precio_basico = p_precio_basico, precio_premium = p_precio_premium,
    precio_inicial = coalesce(p_precio_inicial, precio_inicial),
    email_avisos = coalesce(nullif(trim(p_email_avisos), ''), email_avisos), updated_at = now()
   where id = 1;
end $$;
revoke execute on function public.admin_guardar_config(int, int, numeric, numeric, text, numeric) from public, anon;
grant execute on function public.admin_guardar_config(int, int, numeric, numeric, text, numeric) to authenticated;

-- Los avisos por mail muestran los 3 precios.
create or replace function public.avisos_pendientes() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_hoy date := public.hoy_ar();
begin
  -- 3 días antes de que termine la prueba (al cliente)
  insert into avisos (negocio_id, tipo, referencia)
  select n.id, 'por_vencer', n.prueba_hasta::text from negocios n
   where n.estado = 'prueba' and n.prueba_hasta between v_hoy and v_hoy + 3
  on conflict do nothing;
  -- Terminó la prueba (al cliente y a la administradora). No se avisan pruebas vencidas hace más de una semana.
  insert into avisos (negocio_id, tipo, referencia)
  select n.id, t.tipo, n.prueba_hasta::text from negocios n cross join (values ('vencio'), ('vencio_admin')) t(tipo)
   where n.estado = 'prueba' and n.prueba_hasta < v_hoy and n.prueba_hasta >= v_hoy - 7
  on conflict do nothing;

  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', a.id, 'tipo', a.tipo, 'negocio', n.nombre, 'telefono', n.telefono,
      'plan_solicitado', n.plan_solicitado, 'mp_plan', n.mp_plan,
      'prueba_hasta', n.prueba_hasta, 'gracia_hasta', n.prueba_hasta + c.dias_gracia,
      'pagado_hasta', s.pagado_hasta, 'referencia', a.referencia,
      'email_duenio', d.email, 'duenio', d.nombre, 'email_admin', c.email_avisos,
      'precios', jsonb_build_object('inicial', c.precio_inicial, 'basico', c.precio_basico, 'premium', c.precio_premium)) order by a.id)
    from avisos a
    join negocios n on n.id = a.negocio_id
    cross join plataforma_config c
    left join admin_seguimiento s on s.negocio_id = n.id
    left join lateral (
      select u.nombre, au.email from usuarios u join auth.users au on au.id = u.id
      where u.negocio_id = n.id and u.rol = 'duenio' order by u.created_at limit 1
    ) d on true
    where a.enviado_at is null and a.creado_at > now() - interval '7 days'), '[]'::jsonb);
end $$;
