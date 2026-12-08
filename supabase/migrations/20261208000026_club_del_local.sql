-- Club del local (plan Premium): tarjeta de sellos para los clientes y promos para que vuelvan.
-- El cliente se suma desde la carta QR (nombre, WhatsApp y/o email, acepta recibir promos) y suma un sello por día
-- en que pide. El dueño ve quién no viene hace días, le manda la promo por email (función "club") o por WhatsApp
-- (link que abre el chat con el mensaje escrito) y valida en caja los cupones y los premios.
-- Mientras el dueño no guarda nada, el club usa textos de ejemplo según el rubro del local.

create table public.club_config (
  negocio_id uuid primary key references public.negocios (id) on delete cascade,
  activo boolean not null default true,
  titulo text not null check (length(trim(titulo)) between 1 and 80),
  beneficio text not null check (length(trim(beneficio)) between 1 and 200),
  sellos_meta int not null default 10 check (sellos_meta between 3 and 30),
  premio text not null check (length(trim(premio)) between 1 and 80),
  promo text not null check (length(trim(promo)) between 1 and 120),
  promo_codigo text not null check (promo_codigo ~ '^[A-Z0-9-]{3,20}$'),
  promo_vence date,
  promo_mensaje text not null check (length(trim(promo_mensaje)) between 1 and 600),
  dias_inactivo int not null default 15 check (dias_inactivo between 3 and 180),
  auto_email boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.club_socios (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  codigo text not null default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  telefono text check (telefono ~ '^\+?[0-9]{8,15}$'),
  email text check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 120),
  acepta_promos boolean not null default false,
  sellos int not null default 0 check (sellos >= 0),
  visitas int not null default 0 check (visitas >= 0),
  ultima_visita timestamptz,
  ultimo_envio_at timestamptz,
  baja_at timestamptz,
  creado_at timestamptz not null default now(),
  check (telefono is not null or email is not null),
  unique (negocio_id, codigo)
);
create unique index club_socios_telefono on public.club_socios (negocio_id, telefono) where telefono is not null;
create unique index club_socios_email on public.club_socios (negocio_id, lower(email)) where email is not null;
create index club_socios_negocio on public.club_socios (negocio_id, ultima_visita);

-- Cupones de promo y premios de la tarjeta canjeados en caja.
create table public.club_canjes (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  socio_id uuid references public.club_socios (id) on delete set null,
  tipo text not null check (tipo in ('promo', 'premio')),
  codigo text not null,
  usuario_id uuid references public.usuarios (id) on delete set null,
  creado_at timestamptz not null default now()
);
create index club_canjes_negocio on public.club_canjes (negocio_id, creado_at desc);

-- Todo pasa por las funciones de abajo: nadie lee ni escribe las tablas directo.
alter table public.club_config enable row level security;
alter table public.club_socios enable row level security;
alter table public.club_canjes enable row level security;
revoke all on public.club_config, public.club_socios, public.club_canjes from anon, authenticated;

-- ── Ejemplo según el rubro ──
create or replace function public.club_ejemplo(p_negocio uuid) returns public.club_config
language plpgsql stable security definer set search_path = public as $$
declare n negocios; c club_config; v_rubro text;
begin
  select * into n from negocios where id = p_negocio;
  v_rubro := coalesce(n.rubro, 'heladeria');
  c.negocio_id := p_negocio; c.activo := true; c.sellos_meta := 10; c.dias_inactivo := 15; c.auto_email := false;
  c.titulo := 'Club ' || n.nombre;
  c.promo_vence := current_date + 14;
  case v_rubro
    when 'cafeteria' then c.premio := 'Un café con medialuna gratis'; c.promo := '2x1 en cafés de lunes a jueves'; c.promo_codigo := 'VOLVE2X1';
    when 'restaurante' then c.premio := 'Un postre gratis'; c.promo := 'Postre de regalo con tu plato principal'; c.promo_codigo := 'POSTRE';
    when 'bar' then c.premio := 'Un trago de la casa gratis'; c.promo := '2x1 en tragos en happy hour'; c.promo_codigo := 'BRINDIS';
    when 'pizzeria' then c.premio := 'Una pizza muzzarella gratis'; c.promo := '15% off en cualquier pizza'; c.promo_codigo := 'VOLVE15';
    when 'hamburgueseria' then c.premio := 'Una hamburguesa simple gratis'; c.promo := 'Papas gratis con tu hamburguesa'; c.promo_codigo := 'PAPAS';
    when 'brunch' then c.premio := 'Un brunch para uno gratis'; c.promo := 'Jugo natural de regalo con tu brunch'; c.promo_codigo := 'JUGO';
    else c.premio := 'Un 1/4 kg de helado gratis'; c.promo := '15% off en cualquier helado'; c.promo_codigo := 'VOLVE15';
  end case;
  c.beneficio := 'Sumá un sello cada vez que venís. Con ' || c.sellos_meta || ' sellos: ' || lower(left(c.premio, 1)) || substr(c.premio, 2) || '.';
  c.promo_mensaje := '¡Hola {nombre}! Hace rato que no pasás por {local} y te extrañamos. Esta semana tenés '
    || lower(left(c.promo, 1)) || substr(c.promo, 2) || ' con el código {codigo}. Válido hasta el {vence}.';
  c.updated_at := now();
  return c;
end $$;

-- Lo guardado, o el ejemplo si el dueño todavía no guardó nada.
create or replace function public.club_config_de(p_negocio uuid) returns public.club_config
language plpgsql stable security definer set search_path = public as $$
declare c club_config;
begin
  select * into c from club_config where negocio_id = p_negocio;
  if found then return c; end if;
  return public.club_ejemplo(p_negocio);
end $$;

-- El club funciona en locales Premium que no están pausados, con el club activo.
create or replace function public.club_disponible(p_negocio uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.plan_vigente(p_negocio) = 'premium'
     and public.situacion_local(p_negocio) not in ('vencida', 'suspendido')
     and (public.club_config_de(p_negocio)).activo
$$;

create or replace function public.club_json_config(c public.club_config) returns jsonb
language sql immutable as $$
  select jsonb_build_object('activo', c.activo, 'titulo', c.titulo, 'beneficio', c.beneficio, 'sellos_meta', c.sellos_meta,
    'premio', c.premio, 'promo', c.promo, 'promo_codigo', c.promo_codigo, 'promo_vence', c.promo_vence,
    'promo_mensaje', c.promo_mensaje, 'dias_inactivo', c.dias_inactivo, 'auto_email', c.auto_email)
$$;

-- ── Lo que ve el cliente ──

-- Invitación al club en la carta QR (null si el local no tiene club).
create or replace function public.club_de_mesa(p_codigo text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_neg uuid; n negocios; c club_config;
begin
  select m.negocio_id into v_neg from mesas m where m.codigo = p_codigo and m.activa;
  if v_neg is null or not public.club_disponible(v_neg) then return null; end if;
  select * into n from negocios where id = v_neg;
  c := public.club_config_de(v_neg);
  return jsonb_build_object('clave', substr(md5(v_neg::text), 1, 12), 'negocio', n.nombre, 'color', n.color,
    'titulo', c.titulo, 'beneficio', c.beneficio, 'premio', c.premio, 'sellos_meta', c.sellos_meta);
end $$;

-- Tarjeta del socio (la ve con su link: /club/<token>).
create or replace function public.club_tarjeta(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s club_socios; n negocios; c club_config; v_promo boolean;
begin
  select * into s from club_socios where token = p_token;
  if not found then return null; end if;
  select * into n from negocios where id = s.negocio_id;
  c := public.club_config_de(s.negocio_id);
  v_promo := s.acepta_promos and s.baja_at is null and (c.promo_vence is null or c.promo_vence >= current_date);
  return jsonb_build_object(
    'negocio', n.nombre, 'logo_url', n.logo_url, 'color', n.color, 'activo', public.club_disponible(s.negocio_id),
    'titulo', c.titulo, 'premio', c.premio, 'sellos_meta', c.sellos_meta,
    'nombre', s.nombre, 'sellos', s.sellos, 'visitas', s.visitas,
    'codigo_premio', case when s.sellos >= c.sellos_meta then 'PREMIO-' || s.codigo end,
    'promo', case when v_promo then jsonb_build_object('texto', c.promo, 'codigo', c.promo_codigo, 'vence', c.promo_vence) end,
    'recibe_promos', s.acepta_promos and s.baja_at is null);
end $$;

-- Sumarse al club desde la mesa. Si ya era socio (mismo WhatsApp o email) recupera su tarjeta.
create or replace function public.club_unirse(p_codigo text, p_nombre text, p_telefono text, p_email text, p_acepta boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_neg uuid; v_tel text; v_mail text; v_token uuid;
begin
  select m.negocio_id into v_neg from mesas m where m.codigo = p_codigo and m.activa;
  if v_neg is null then raise exception 'mesa_invalida'; end if;
  if not public.club_disponible(v_neg) then raise exception 'club_no_disponible'; end if;
  v_tel := nullif(regexp_replace(coalesce(p_telefono, ''), '[^0-9+]', '', 'g'), '');
  v_mail := nullif(lower(trim(coalesce(p_email, ''))), '');
  if v_tel is null and v_mail is null then raise exception 'falta_contacto'; end if;
  if v_tel is not null and v_tel !~ '^\+?[0-9]{8,15}$' then raise exception 'telefono_invalido'; end if;
  if v_mail is not null and v_mail !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'email_invalido'; end if;
  if length(trim(coalesce(p_nombre, ''))) not between 1 and 60 then raise exception 'falta_nombre'; end if;

  select token into v_token from club_socios
   where negocio_id = v_neg and ((v_tel is not null and telefono = v_tel) or (v_mail is not null and lower(email) = v_mail))
   order by creado_at limit 1;
  if v_token is not null then
    update club_socios set acepta_promos = acepta_promos or coalesce(p_acepta, false),
      baja_at = case when coalesce(p_acepta, false) then null else baja_at end
     where token = v_token;
    return v_token;
  end if;

  -- Freno contra altas en masa: 30 por local cada 10 minutos.
  if (select count(*) from club_socios where negocio_id = v_neg and creado_at > now() - interval '10 minutes') >= 30 then
    raise exception 'demasiados_pedidos';
  end if;
  insert into club_socios (negocio_id, nombre, telefono, email, acepta_promos)
  values (v_neg, trim(p_nombre), v_tel, v_mail, coalesce(p_acepta, false))
  returning token into v_token;
  return v_token;
end $$;

-- Sello de la visita: después de pedir desde la mesa. Uno por día, y solo si esa mesa pidió hace poco.
create or replace function public.club_visita(p_token uuid, p_codigo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s club_socios; v_mesa mesas; v_sumado boolean := false;
begin
  select * into s from club_socios where token = p_token for update;
  if not found then raise exception 'socio_invalido'; end if;
  select * into v_mesa from mesas where codigo = p_codigo and activa;
  if not found or v_mesa.negocio_id <> s.negocio_id then raise exception 'mesa_invalida'; end if;
  if public.club_disponible(s.negocio_id)
     and exists (select 1 from pedidos p where p.mesa_id = v_mesa.id and p.estado <> 'cancelado' and p.creado_at > now() - interval '3 hours')
     and (s.ultima_visita is null or (s.ultima_visita at time zone 'America/Argentina/Buenos_Aires')::date
                                      < (now() at time zone 'America/Argentina/Buenos_Aires')::date) then
    update club_socios set sellos = sellos + 1, visitas = visitas + 1, ultima_visita = now() where id = s.id;
    v_sumado := true;
  end if;
  return public.club_tarjeta(p_token) || jsonb_build_object('sumado', v_sumado);
end $$;

-- Darse de baja de las promos (link de los mensajes). La tarjeta de sellos sigue.
create or replace function public.club_baja(p_token uuid) returns void
language sql security definer set search_path = public as $$
  update club_socios set acepta_promos = false, baja_at = coalesce(baja_at, now()) where token = p_token
$$;

-- ── Lo que ve el dueño ──

create or replace function public.club_panel() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_neg uuid; c club_config;
begin
  if not public.puede_administrar() then raise exception 'sin_permiso'; end if;
  v_neg := public.mi_negocio();
  c := public.club_config_de(v_neg);
  return jsonb_build_object(
    'config', public.club_json_config(c),
    'guardado', exists (select 1 from club_config where negocio_id = v_neg),
    'socios', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'token', s.token, 'nombre', s.nombre, 'telefono', s.telefono, 'email', s.email,
        'recibe_promos', s.acepta_promos and s.baja_at is null, 'sellos', s.sellos, 'visitas', s.visitas,
        'ultima_visita', s.ultima_visita, 'creado_at', s.creado_at, 'ultimo_envio_at', s.ultimo_envio_at)
      order by coalesce(s.ultima_visita, s.creado_at)) from club_socios s where s.negocio_id = v_neg), '[]'::jsonb),
    'volvieron_30d', (select count(*) from club_canjes where negocio_id = v_neg and tipo = 'promo' and creado_at > now() - interval '30 days'),
    'premios_30d', (select count(*) from club_canjes where negocio_id = v_neg and tipo = 'premio' and creado_at > now() - interval '30 days'));
end $$;

create or replace function public.club_guardar(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_neg uuid;
begin
  if not public.puede_administrar() then raise exception 'sin_permiso'; end if;
  v_neg := public.mi_negocio();
  insert into club_config (negocio_id, activo, titulo, beneficio, sellos_meta, premio, promo, promo_codigo, promo_vence,
                           promo_mensaje, dias_inactivo, auto_email, updated_at)
  values (v_neg, coalesce((p->>'activo')::boolean, true), trim(p->>'titulo'), trim(p->>'beneficio'), (p->>'sellos_meta')::int,
          trim(p->>'premio'), trim(p->>'promo'), upper(trim(p->>'promo_codigo')), nullif(p->>'promo_vence', '')::date,
          trim(p->>'promo_mensaje'), (p->>'dias_inactivo')::int, coalesce((p->>'auto_email')::boolean, false), now())
  on conflict (negocio_id) do update set
    activo = excluded.activo, titulo = excluded.titulo, beneficio = excluded.beneficio, sellos_meta = excluded.sellos_meta,
    premio = excluded.premio, promo = excluded.promo, promo_codigo = excluded.promo_codigo, promo_vence = excluded.promo_vence,
    promo_mensaje = excluded.promo_mensaje, dias_inactivo = excluded.dias_inactivo, auto_email = excluded.auto_email,
    updated_at = now();
end $$;

-- Validar en caja un cupón de promo o el premio de una tarjeta completa.
create or replace function public.club_validar(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_neg uuid; c club_config; v_cod text; s club_socios;
begin
  if not public.puede_administrar() then raise exception 'sin_permiso'; end if;
  v_neg := public.mi_negocio();
  c := public.club_config_de(v_neg);
  v_cod := upper(trim(coalesce(p_codigo, '')));
  if v_cod = c.promo_codigo then
    if c.promo_vence is not null and c.promo_vence < current_date then
      return jsonb_build_object('ok', false, 'motivo', 'vencido');
    end if;
    insert into club_canjes (negocio_id, tipo, codigo, usuario_id) values (v_neg, 'promo', v_cod, auth.uid());
    return jsonb_build_object('ok', true, 'tipo', 'promo', 'texto', c.promo);
  end if;
  if v_cod like 'PREMIO-%' then
    select * into s from club_socios where negocio_id = v_neg and codigo = substr(v_cod, 8) for update;
    if found then
      if s.sellos < c.sellos_meta then
        return jsonb_build_object('ok', false, 'motivo', 'incompleta', 'nombre', s.nombre, 'sellos', s.sellos, 'meta', c.sellos_meta);
      end if;
      update club_socios set sellos = sellos - c.sellos_meta where id = s.id;
      insert into club_canjes (negocio_id, socio_id, tipo, codigo, usuario_id) values (v_neg, s.id, 'premio', v_cod, auth.uid());
      return jsonb_build_object('ok', true, 'tipo', 'premio', 'texto', c.premio, 'nombre', s.nombre);
    end if;
  end if;
  return jsonb_build_object('ok', false, 'motivo', 'no_existe');
end $$;

-- El dueño anota que le escribió por WhatsApp (para no repetirle enseguida).
create or replace function public.club_anotar_envio(p_socio uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.puede_administrar() then raise exception 'sin_permiso'; end if;
  update club_socios set ultimo_envio_at = now() where id = p_socio and negocio_id = public.mi_negocio();
end $$;

-- Emails de la promo que pidió el dueño: socios con email que aceptan promos y no vienen hace p_dias días.
-- No repite a quien ya recibió algo en los últimos 3 días. Deja anotado el envío y devuelve los datos para mandarlo.
create or replace function public.club_preparar_envio(p_dias int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_neg uuid; n negocios; c club_config; v_lista jsonb;
begin
  if not public.puede_administrar() then raise exception 'sin_permiso'; end if;
  v_neg := public.mi_negocio();
  select * into n from negocios where id = v_neg;
  c := public.club_config_de(v_neg);
  with elegidos as (
    update club_socios s set ultimo_envio_at = now()
     where s.negocio_id = v_neg and s.email is not null and s.acepta_promos and s.baja_at is null
       and coalesce(s.ultima_visita, s.creado_at) <= now() - make_interval(days => greatest(coalesce(p_dias, 0), 0))
       and (s.ultimo_envio_at is null or s.ultimo_envio_at < now() - interval '3 days')
    returning s.id, s.token, s.nombre, s.email)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'token', token, 'nombre', nombre, 'email', email)), '[]'::jsonb)
    into v_lista from elegidos;
  return jsonb_build_object('negocio', n.nombre, 'color', n.color, 'logo_url', n.logo_url,
    'config', public.club_json_config(c), 'socios', v_lista);
end $$;

-- Emails automáticos (los pide la función "club" desde el cron diario, con la clave de servicio).
create or replace function public.club_envios_automaticos() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_res jsonb := '[]'::jsonb; r record; c club_config; v_lista jsonb;
begin
  for r in select n.* from negocios n join club_config k on k.negocio_id = n.id where k.auto_email and k.activo loop
    if not public.club_disponible(r.id) then continue; end if;
    c := public.club_config_de(r.id);
    if c.promo_vence is not null and c.promo_vence < current_date then continue; end if;
    with elegidos as (
      update club_socios s set ultimo_envio_at = now()
       where s.negocio_id = r.id and s.email is not null and s.acepta_promos and s.baja_at is null
         and coalesce(s.ultima_visita, s.creado_at) <= now() - make_interval(days => c.dias_inactivo)
         and (s.ultimo_envio_at is null or s.ultimo_envio_at < now() - make_interval(days => c.dias_inactivo))
      returning s.id, s.token, s.nombre, s.email)
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'token', token, 'nombre', nombre, 'email', email)), '[]'::jsonb)
      into v_lista from elegidos;
    if jsonb_array_length(v_lista) > 0 then
      v_res := v_res || jsonb_build_object('negocio', r.nombre, 'color', r.color, 'logo_url', r.logo_url,
        'config', public.club_json_config(c), 'socios', v_lista);
    end if;
  end loop;
  return v_res;
end $$;

-- ── Permisos ──
revoke execute on function public.club_ejemplo(uuid), public.club_config_de(uuid), public.club_disponible(uuid),
  public.club_json_config(public.club_config), public.club_envios_automaticos() from public, anon, authenticated;
revoke execute on function public.club_de_mesa(text), public.club_tarjeta(uuid), public.club_unirse(text, text, text, text, boolean),
  public.club_visita(uuid, text), public.club_baja(uuid), public.club_panel(), public.club_guardar(jsonb),
  public.club_validar(text), public.club_anotar_envio(uuid), public.club_preparar_envio(int) from public;
grant execute on function public.club_de_mesa(text), public.club_tarjeta(uuid), public.club_unirse(text, text, text, text, boolean),
  public.club_visita(uuid, text), public.club_baja(uuid) to anon, authenticated;
grant execute on function public.club_panel(), public.club_guardar(jsonb), public.club_validar(text),
  public.club_anotar_envio(uuid), public.club_preparar_envio(int) to authenticated;
grant execute on function public.club_envios_automaticos() to service_role;
