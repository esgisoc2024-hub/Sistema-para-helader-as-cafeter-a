-- Reservas (plan Premium).
-- El cliente arma su pedido de reserva en mesamatch.com/reservar/<dirección-del-local> y se lo manda al local por WhatsApp:
-- eso NO se guarda en la base. Lo que sí se guarda:
--   1) reservas_config: los ajustes de cada local (WhatsApp, días, horarios, personas, anticipación).
--   2) reservas: la agenda que carga el personal con las reservas que confirmó (por WhatsApp, teléfono o en persona),
--      con mesa opcional. La mesa asignada se ve "Reservada" en el plano desde 30 minutos antes.
-- Zona horaria: America/Argentina/Buenos_Aires (sin horario de verano).
-- Todo es nuevo: no cambia mesas, pedidos ni cobros.

-- ───────── Dirección pública del local ─────────
-- Es la misma columna negocios.subdominio que arma el PR de subdominios (nombre-del-local.mesamatch.com), con las mismas
-- reglas. Se crea acá solo si todavía no existe, así las reservas no dependen de ese PR.
create table if not exists public.subdominios_reservados (nombre text primary key);
insert into public.subdominios_reservados (nombre) values
  ('www'), ('app'), ('api'), ('admin'), ('panel'), ('login'), ('registro'), ('bienvenida'), ('restablecer'),
  ('mail'), ('email'), ('correo'), ('smtp'), ('imap'), ('pop'), ('ftp'), ('ns1'), ('ns2'), ('mx'),
  ('blog'), ('ayuda'), ('soporte'), ('help'), ('docs'), ('status'), ('estado'), ('cdn'), ('static'), ('assets'),
  ('dev'), ('test'), ('prueba'), ('staging'), ('preview'), ('demo'), ('local'), ('locales'),
  ('mesamatch'), ('mesa-match'), ('emuna'), ('vercel'), ('supabase'), ('pagos'), ('pago'), ('cobros'), ('factura')
on conflict do nothing;
alter table public.subdominios_reservados enable row level security;
revoke all on public.subdominios_reservados from anon, authenticated;

create or replace function public.texto_a_subdominio(p text) returns text
language sql immutable set search_path = public as $$
  select left(trim(both '-' from regexp_replace(regexp_replace(
           translate(lower(coalesce(p, '')), 'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc'),
           '[^a-z0-9]+', '-', 'g'), '-{2,}', '-', 'g')), 30)
$$;

alter table public.negocios add column if not exists subdominio text;

create or replace function public.subdominio_libre(p_nombre text, p_ignorar uuid default null) returns text
language plpgsql stable security definer set search_path = public as $$
declare base text := trim(both '-' from public.texto_a_subdominio(p_nombre)); candidato text; n int := 1;
begin
  if length(base) < 3 then base := rtrim(left('local-' || base, 30), '-'); end if;
  if length(base) < 3 then base := 'local'; end if;
  base := rtrim(left(base, 26), '-');
  candidato := base;
  while exists (select 1 from subdominios_reservados where nombre = candidato)
     or exists (select 1 from negocios where subdominio = candidato and id is distinct from p_ignorar) loop
    n := n + 1;
    candidato := base || '-' || n;
  end loop;
  return candidato;
end $$;
revoke execute on function public.subdominio_libre(text, uuid) from public, anon, authenticated;

do $$
declare r record;
begin
  for r in select id, nombre from public.negocios where subdominio is null order by created_at, id loop
    update public.negocios set subdominio = public.subdominio_libre(r.nombre, r.id) where id = r.id;
  end loop;
  if not exists (select 1 from pg_constraint where conname = 'negocios_subdominio_unico') then
    alter table public.negocios alter column subdominio set not null;
    alter table public.negocios add constraint negocios_subdominio_unico unique (subdominio);
    alter table public.negocios add constraint negocios_subdominio_formato
      check (subdominio ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$' and subdominio !~ '--');
  end if;
end $$;

create or replace function public.negocio_subdominio_inicial() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.subdominio is null or new.subdominio = '' then
    new.subdominio := public.subdominio_libre(new.nombre, new.id);
  end if;
  return new;
end $$;
drop trigger if exists negocios_subdominio_inicial on public.negocios;
create trigger negocios_subdominio_inicial before insert on public.negocios
  for each row execute function public.negocio_subdominio_inicial();

-- ───────── ¿El local puede usar reservas? ─────────
create or replace function public.reservas_disponible(p_negocio uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.plan_vigente(p_negocio) = 'premium'
     and public.situacion_local(p_negocio) not in ('vencida', 'suspendido'), false)
$$;
revoke execute on function public.reservas_disponible(uuid) from public, anon;
grant execute on function public.reservas_disponible(uuid) to authenticated;

-- ───────── Ajustes de reservas de cada local ─────────
create table public.reservas_config (
  negocio_id uuid primary key references public.negocios (id) on delete cascade,
  activa boolean not null default false,
  -- WhatsApp que recibe las reservas. Vacío = el teléfono del local.
  whatsapp text check (whatsapp is null or whatsapp ~ '^[0-9+ ()-]{8,20}$'),
  -- Días que toma reservas: 0 = domingo … 6 = sábado.
  dias int[] not null default '{0,1,2,3,4,5,6}' check (dias <@ '{0,1,2,3,4,5,6}' and cardinality(dias) between 1 and 7),
  -- Horarios en los que se puede empezar una reserva: [{"desde":"12:00","hasta":"15:00"}, …]
  franjas jsonb not null default '[{"desde":"20:00","hasta":"23:00"}]' check (jsonb_typeof(franjas) = 'array'),
  intervalo_min int not null default 30 check (intervalo_min in (15, 30, 60)),
  duracion_min int not null default 90 check (duracion_min between 30 and 360),
  -- Personas por turno: no bloquea, avisa en la agenda cuando se pasa.
  capacidad_turno int check (capacidad_turno is null or capacidad_turno between 1 and 2000),
  min_personas int not null default 1 check (min_personas between 1 and 50),
  max_personas int not null default 10 check (max_personas between 1 and 100),
  anticipacion_min_horas int not null default 2 check (anticipacion_min_horas between 0 and 168),
  anticipacion_max_dias int not null default 30 check (anticipacion_max_dias between 1 and 365),
  mensaje text check (mensaje is null or length(mensaje) <= 300),
  boton_en_carta boolean not null default true,
  actualizado_at timestamptz not null default now(),
  check (min_personas <= max_personas)
);

-- Cada franja: "HH:MM" con desde < hasta (no cruzan la medianoche; para la madrugada se carga otra franja).
create or replace function public.franjas_validas(p jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare f jsonb;
begin
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) not between 1 and 6 then return false; end if;
  for f in select * from jsonb_array_elements(p) loop
    if coalesce(f->>'desde', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or coalesce(f->>'hasta', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or (f->>'desde') >= (f->>'hasta') then
      return false;
    end if;
  end loop;
  return true;
end $$;
alter table public.reservas_config add constraint reservas_config_franjas check (public.franjas_validas(franjas));

alter table public.reservas_config enable row level security;
create policy reservas_config_ver on public.reservas_config for select to authenticated
  using (negocio_id = (select public.mi_negocio()));
create policy reservas_config_duenio on public.reservas_config for all to authenticated
  using (negocio_id = (select public.mi_negocio()) and (select public.mi_rol()) = 'duenio')
  with check (negocio_id = (select public.mi_negocio()) and (select public.mi_rol()) = 'duenio'
              and public.reservas_disponible(negocio_id));
revoke all on public.reservas_config from anon;

-- ───────── Agenda de reservas ─────────
create table public.reservas (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  inicio timestamptz not null,
  personas int not null check (personas between 1 and 200),
  nombre text not null check (length(trim(nombre)) between 1 and 80),
  telefono text check (telefono is null or length(telefono) <= 30),
  email text check (email is null or (length(email) <= 120 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  notas text check (notas is null or length(notas) <= 500),
  mesa_id uuid references public.mesas (id) on delete set null,
  -- 'pendiente' queda para cuando el cliente pueda reservar solo desde la web.
  estado text not null default 'confirmada' check (estado in ('pendiente', 'confirmada', 'cancelada', 'asistio', 'no_vino')),
  origen text not null default 'whatsapp' check (origen in ('whatsapp', 'telefono', 'presencial', 'web', 'otro')),
  creado_por uuid references public.usuarios (id) on delete set null default auth.uid(),
  creado_at timestamptz not null default now(),
  actualizado_at timestamptz not null default now(),
  -- Para más adelante (sin uso todavía): seña, recordatorio del día anterior y vínculo con otros sistemas (Fudo).
  sena_monto numeric(12, 2) check (sena_monto is null or sena_monto >= 0),
  recordatorio_enviado_at timestamptz,
  ref_externa text
);
create index reservas_negocio_inicio on public.reservas (negocio_id, inicio);
create index reservas_mesa on public.reservas (mesa_id, inicio) where mesa_id is not null;
create index reservas_creado_por on public.reservas (creado_por);

-- Reglas al cargar o cambiar una reserva:
--  · el local no cambia; la mesa tiene que ser del mismo local;
--  · no se carga una reserva nueva en el pasado (hasta 1 hora atrás, para anotar a quien ya llegó);
--  · la misma mesa no puede tener dos reservas activas que se pisen (con un candado por mesa, así dos personas del
--    equipo que asignan la misma mesa a la vez no la duplican).
create or replace function public.reservas_validar() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_dur int;
begin
  if tg_op = 'UPDATE' and new.negocio_id <> old.negocio_id then raise exception 'sin_permiso'; end if;
  new.nombre := trim(new.nombre);
  new.actualizado_at := now();

  if (tg_op = 'INSERT' or new.inicio is distinct from old.inicio) and new.inicio < now() - interval '1 hour' then
    raise exception 'reserva_en_el_pasado';
  end if;

  if new.mesa_id is not null then
    if not exists (select 1 from mesas m where m.id = new.mesa_id and m.negocio_id = new.negocio_id) then
      raise exception 'mesa_invalida';
    end if;
    if new.estado in ('pendiente', 'confirmada') then
      perform pg_advisory_xact_lock(hashtext('reserva-mesa-' || new.mesa_id::text));
      select duracion_min into v_dur from reservas_config where negocio_id = new.negocio_id;
      v_dur := coalesce(v_dur, 90);
      if exists (
        select 1 from reservas r
        where r.mesa_id = new.mesa_id and r.id <> new.id and r.estado in ('pendiente', 'confirmada')
          and r.inicio < new.inicio + make_interval(mins => v_dur)
          and new.inicio < r.inicio + make_interval(mins => v_dur)
      ) then
        raise exception 'mesa_ya_reservada';
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger reservas_validar before insert or update on public.reservas
  for each row execute function public.reservas_validar();

-- Todo el personal del local ve y carga reservas (el mozo también atiende el teléfono). Borrar: solo el dueño.
-- Cargar y cambiar solo con el plan Premium vigente.
alter table public.reservas enable row level security;
create policy reservas_ver on public.reservas for select to authenticated
  using (negocio_id = (select public.mi_negocio()));
create policy reservas_cargar on public.reservas for insert to authenticated
  with check (negocio_id = (select public.mi_negocio()) and public.reservas_disponible(negocio_id));
create policy reservas_cambiar on public.reservas for update to authenticated
  using (negocio_id = (select public.mi_negocio()))
  with check (negocio_id = (select public.mi_negocio()) and public.reservas_disponible(negocio_id));
create policy reservas_borrar on public.reservas for delete to authenticated
  using (negocio_id = (select public.mi_negocio()) and (select public.mi_rol()) = 'duenio');
revoke all on public.reservas from anon;

-- Mesas que hay que mostrar "Reservada" ahora: reserva activa con mesa, desde 30 minutos antes de la hora
-- hasta que termina su duración (o hasta que la marcan asistió / no vino / cancelada).
create or replace function public.mesas_reservadas() returns table (mesa_id uuid, inicio timestamptz, nombre text, personas int)
language sql stable security invoker set search_path = public as $$
  select r.mesa_id, r.inicio, r.nombre, r.personas
  from reservas r
  left join reservas_config c on c.negocio_id = r.negocio_id
  where r.negocio_id = public.mi_negocio()
    and r.mesa_id is not null and r.estado in ('pendiente', 'confirmada')
    and r.inicio <= now() + interval '30 minutes'
    and r.inicio + make_interval(mins => coalesce(c.duracion_min, 90)) > now()
  order by r.inicio
$$;
revoke execute on function public.mesas_reservadas() from public, anon;
grant execute on function public.mesas_reservadas() to authenticated;

-- ───────── Públicas (sin login) ─────────
-- Datos para la página de reservas: marca del local y sus ajustes. Nada de las reservas cargadas.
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
    'min_personas', c.min_personas,
    'max_personas', c.max_personas,
    'anticipacion_min_horas', c.anticipacion_min_horas,
    'anticipacion_max_dias', c.anticipacion_max_dias,
    'mensaje', c.mensaje
  );
end $$;
revoke execute on function public.reservas_local(text) from public;
grant execute on function public.reservas_local(text) to anon, authenticated;

-- Botón "Reservar" en la carta QR: la dirección del local, si tiene las reservas prendidas y el botón activado.
create or replace function public.reservas_de_mesa(p_codigo text) returns text
language sql stable security definer set search_path = public as $$
  select n.subdominio from mesas m
  join negocios n on n.id = m.negocio_id
  join reservas_config c on c.negocio_id = n.id
  where m.codigo = p_codigo and c.activa and c.boton_en_carta and public.reservas_disponible(n.id)
$$;
revoke execute on function public.reservas_de_mesa(text) from public;
grant execute on function public.reservas_de_mesa(text) to anon, authenticated;
