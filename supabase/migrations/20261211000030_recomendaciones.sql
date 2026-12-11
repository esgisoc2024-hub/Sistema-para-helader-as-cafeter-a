-- Recomendá Mesa Match: cada local tiene su código para recomendar el sistema a otros locales.
-- Un local nuevo carga el código al registrarse (o desde "Mi cuenta" mientras está en prueba) y queda anotado
-- quién lo recomendó. La administradora ve en "Mis locales" quién trajo a quién y si el nuevo ya paga.
-- Premios (un solo mes): cuando el nuevo paga su primer mes, el nuevo gana 10% de ese pago y el que recomendó 40%
-- de un pago suyo. La administradora los aprueba en "Mis locales" y la función "recomendaciones" devuelve
-- ese porcentaje por Mercado Pago sobre el último pago aprobado. Todo es aditivo. Para volver atrás: supabase/revertir/20261211000030_recomendaciones.sql

-- ── Código de cada local y quién lo recomendó ──
create or replace function public.nuevo_codigo_recomendacion() returns text
language sql volatile set search_path = public as $$
  select 'MM' || upper(substr(md5(gen_random_uuid()::text), 1, 6))
$$;

alter table public.negocios
  add column if not exists codigo_recomendacion text,
  add column if not exists recomendado_por uuid references public.negocios (id) on delete set null,
  add column if not exists recomendado_at timestamptz;
update public.negocios set codigo_recomendacion = public.nuevo_codigo_recomendacion() where codigo_recomendacion is null;
alter table public.negocios alter column codigo_recomendacion set default public.nuevo_codigo_recomendacion();
alter table public.negocios alter column codigo_recomendacion set not null;
create unique index if not exists negocios_codigo_recomendacion on public.negocios (codigo_recomendacion);
create index if not exists negocios_recomendado_por on public.negocios (recomendado_por) where recomendado_por is not null;
alter table public.negocios drop constraint if exists negocios_no_se_recomienda_solo;
alter table public.negocios add constraint negocios_no_se_recomienda_solo check (recomendado_por is distinct from id);
-- Nadie las cambia desde el navegador: solo por las funciones de abajo (negocios tiene permisos de update por columna).

-- ── El dueño de un local nuevo carga el código de quien lo recomendó ──
-- Solo una vez, solo mientras no pagó todavía y dentro de los primeros 30 días.
create or replace function public.usar_codigo_recomendacion(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n negocios; v_quien negocios; v_cod text := upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if public.mi_rol() is distinct from 'duenio' then raise exception 'sin_permiso'; end if;
  select * into n from negocios where id = public.mi_negocio() for update;
  if n.recomendado_por is not null then raise exception 'ya_tiene_recomendacion'; end if;
  if n.mp_estado is not null or n.estado = 'activo' or n.created_at < now() - interval '30 days' then
    raise exception 'recomendacion_fuera_de_plazo';
  end if;
  select * into v_quien from negocios where codigo_recomendacion = v_cod;
  if not found then raise exception 'codigo_recomendacion_invalido'; end if;
  if v_quien.id = n.id then raise exception 'codigo_recomendacion_propio'; end if;
  update negocios set recomendado_por = v_quien.id, recomendado_at = now() where id = n.id;
  return jsonb_build_object('ok', true, 'local', v_quien.nombre);
end $$;

-- ── Lo que ve el dueño en "Mi cuenta" ──
create or replace function public.mi_recomendacion() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare n negocios;
begin
  if public.mi_rol() is distinct from 'duenio' then raise exception 'sin_permiso'; end if;
  select * into n from negocios where id = public.mi_negocio();
  return jsonb_build_object(
    'codigo', n.codigo_recomendacion,
    'recomendado_por', (select r.nombre from negocios r where r.id = n.recomendado_por),
    'puede_cargar_codigo', n.recomendado_por is null and n.mp_estado is null and n.estado <> 'activo' and n.created_at >= now() - interval '30 days',
    -- De los locales que recomendó se ve solo el nombre y si ya paga (nada de sus datos).
    'recomendados', coalesce((select jsonb_agg(jsonb_build_object(
        'nombre', r.nombre, 'desde', r.recomendado_at, 'paga', r.mp_estado = 'authorized' and r.estado = 'activo')
        order by r.recomendado_at desc)
      from negocios r where r.recomendado_por = n.id), '[]'::jsonb)
  );
end $$;

-- ── Premios por recomendar (un solo mes cada uno) ──
create table if not exists public.recomendacion_premios (
  id uuid primary key default gen_random_uuid(),
  beneficiario_id uuid not null references public.negocios (id) on delete cascade,
  referido_id uuid not null references public.negocios (id) on delete cascade, -- el local nuevo que originó el premio
  tipo text not null check (tipo in ('recomendo', 'nuevo')),
  porcentaje int not null check (porcentaje between 1 and 100),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aplicado', 'descartado')),
  mp_pago_id text,
  mp_devolucion_id text,
  monto_devuelto numeric(12, 2),
  creado_at timestamptz not null default now(),
  resuelto_at timestamptz,
  unique (referido_id, tipo)
);
alter table public.recomendacion_premios enable row level security; -- sin políticas: solo por funciones
revoke all on public.recomendacion_premios from anon, authenticated;

-- Crea los premios de los locales recomendados que ya pagaron su primer mes (no repite).
create or replace function public.recomendacion_generar_premios() returns void
language sql security definer set search_path = public as $$
  insert into recomendacion_premios (beneficiario_id, referido_id, tipo, porcentaje)
  select x.beneficiario, x.referido, x.tipo, x.pct from (
    select r.id referido, r.id beneficiario, 'nuevo' tipo, 10 pct from negocios r
     where r.recomendado_por is not null and r.mp_estado = 'authorized' and r.estado = 'activo'
    union all
    select r.id, r.recomendado_por, 'recomendo', 40 from negocios r
     where r.recomendado_por is not null and r.mp_estado = 'authorized' and r.estado = 'activo') x
  on conflict (referido_id, tipo) do nothing
$$;

-- ── Para "Mis locales": quién recomendó a quién y los premios ──
create or replace function public.admin_recomendaciones() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'sin_permiso'; end if;
  perform public.recomendacion_generar_premios();
  return jsonb_build_object(
    'recomendaciones', coalesce((select jsonb_agg(jsonb_build_object(
        'nuevo_id', r.id, 'nuevo', r.nombre, 'nuevo_paga', r.mp_estado = 'authorized' and r.estado = 'activo',
        'desde', r.recomendado_at, 'recomendo_id', q.id, 'recomendo', q.nombre)
        order by r.recomendado_at desc)
      from negocios r join negocios q on q.id = r.recomendado_por), '[]'::jsonb),
    'premios', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'tipo', p.tipo, 'porcentaje', p.porcentaje, 'estado', p.estado,
        'beneficiario', b.nombre, 'beneficiario_paga', b.mp_estado = 'authorized', 'referido', r.nombre,
        'monto_devuelto', p.monto_devuelto, 'creado_at', p.creado_at, 'resuelto_at', p.resuelto_at)
        order by (p.estado = 'pendiente') desc, p.creado_at desc)
      from recomendacion_premios p join negocios b on b.id = p.beneficiario_id join negocios r on r.id = p.referido_id), '[]'::jsonb)
  );
end $$;

-- Descartar un premio (por ejemplo, si el local se dio de baja).
create or replace function public.admin_descartar_premio(p_premio uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'sin_permiso'; end if;
  update recomendacion_premios set estado = 'descartado', resuelto_at = now() where id = p_premio and estado = 'pendiente';
  if not found then raise exception 'premio_invalido'; end if;
end $$;

-- Lo usa la función "recomendaciones" (con la clave de servicio) para aplicar un premio.
create or replace function public.premio_para_aplicar(p_premio uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.id, 'porcentaje', p.porcentaje, 'estado', p.estado, 'preapproval', b.mp_preapproval_id, 'local', b.nombre)
    from recomendacion_premios p join negocios b on b.id = p.beneficiario_id where p.id = p_premio
$$;
create or replace function public.premio_marcar_aplicado(p_premio uuid, p_pago text, p_devolucion text, p_monto numeric) returns void
language sql security definer set search_path = public as $$
  update recomendacion_premios set estado = 'aplicado', resuelto_at = now(), mp_pago_id = p_pago,
         mp_devolucion_id = p_devolucion, monto_devuelto = p_monto
   where id = p_premio and estado = 'pendiente'
$$;

-- ── Permisos ──
revoke execute on function public.nuevo_codigo_recomendacion() from public, anon, authenticated;
revoke execute on function public.usar_codigo_recomendacion(text) from public, anon;
revoke execute on function public.mi_recomendacion() from public, anon;
revoke execute on function public.admin_recomendaciones() from public, anon;
revoke execute on function public.recomendacion_generar_premios() from public, anon, authenticated;
revoke execute on function public.admin_descartar_premio(uuid) from public, anon;
revoke execute on function public.premio_para_aplicar(uuid) from public, anon, authenticated;
revoke execute on function public.premio_marcar_aplicado(uuid, text, text, numeric) from public, anon, authenticated;
grant execute on function public.admin_descartar_premio(uuid) to authenticated;
grant execute on function public.usar_codigo_recomendacion(text) to authenticated;
grant execute on function public.mi_recomendacion() to authenticated;
grant execute on function public.admin_recomendaciones() to authenticated;
-- La función "recomendaciones" usa la clave de servicio: necesita estas dos (y el valor por defecto del código).
grant execute on function public.premio_para_aplicar(uuid) to service_role;
grant execute on function public.premio_marcar_aplicado(uuid, text, text, numeric) to service_role;
grant execute on function public.nuevo_codigo_recomendacion() to service_role;
