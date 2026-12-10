-- Cada local tiene su propia dirección: nombre-del-local.mesamatch.com (carta, QR y panel).
-- 1) negocios.subdominio: único, se arma solo con el nombre del local al registrarse y el dueño lo puede cambiar.
-- 2) A los locales que ya existen se les arma ahora con su nombre.
-- 3) Funciones públicas para la página del local y para mandar los QR viejos (mesamatch.com/m/...) a la dirección nueva.

-- ── Palabras que no puede usar ningún local (son del sistema o se pueden prestar a confusión) ──
create table public.subdominios_reservados (nombre text primary key);
insert into public.subdominios_reservados (nombre) values
  ('www'), ('app'), ('api'), ('admin'), ('panel'), ('login'), ('registro'), ('bienvenida'), ('restablecer'),
  ('mail'), ('email'), ('correo'), ('smtp'), ('imap'), ('pop'), ('ftp'), ('ns1'), ('ns2'), ('mx'),
  ('blog'), ('ayuda'), ('soporte'), ('help'), ('docs'), ('status'), ('estado'), ('cdn'), ('static'), ('assets'),
  ('dev'), ('test'), ('prueba'), ('staging'), ('preview'), ('demo'), ('local'), ('locales'),
  ('mesamatch'), ('mesa-match'), ('emuna'), ('vercel'), ('supabase'), ('pagos'), ('pago'), ('cobros'), ('factura')
on conflict do nothing;
alter table public.subdominios_reservados enable row level security;
revoke all on public.subdominios_reservados from anon, authenticated;

-- Pasa un nombre a formato de dirección: minúsculas, sin acentos, solo letras, números y guiones. Entre 3 y 30 letras.
create or replace function public.texto_a_subdominio(p text) returns text
language sql immutable set search_path = public as $$
  select left(trim(both '-' from regexp_replace(regexp_replace(
           translate(lower(coalesce(p, '')), 'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc'),
           '[^a-z0-9]+', '-', 'g'), '-{2,}', '-', 'g')), 30)
$$;

-- Primera dirección libre a partir de un nombre: "nahuel", "nahuel-2", "nahuel-3"…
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

alter table public.negocios add column subdominio text;

-- Locales que ya existen: se les arma con su nombre, del más viejo al más nuevo (el primero se queda el nombre limpio).
do $$
declare r record;
begin
  for r in select id, nombre from public.negocios where subdominio is null order by created_at, id loop
    update public.negocios set subdominio = public.subdominio_libre(r.nombre, r.id) where id = r.id;
  end loop;
end $$;

alter table public.negocios alter column subdominio set not null;
alter table public.negocios add constraint negocios_subdominio_unico unique (subdominio);
alter table public.negocios add constraint negocios_subdominio_formato
  check (subdominio ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$' and subdominio !~ '--');

-- Locales nuevos: se arma solo al crearse (sirve para crear_negocio y cualquier otro camino).
create or replace function public.negocio_subdominio_inicial() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.subdominio is null or new.subdominio = '' then
    new.subdominio := public.subdominio_libre(new.nombre, new.id);
  end if;
  return new;
end $$;
create trigger negocios_subdominio_inicial before insert on public.negocios
  for each row execute function public.negocio_subdominio_inicial();

-- ── El dueño cambia la dirección de su local ──
-- Los QR ya impresos siguen andando: el código de cada mesa no cambia y sirve con cualquier dirección.
create or replace function public.cambiar_subdominio(p_subdominio text) returns text
language plpgsql security definer set search_path = public as $$
declare v_neg uuid := public.mi_negocio(); v text := lower(trim(coalesce(p_subdominio, '')));
begin
  if v_neg is null or public.mi_rol() <> 'duenio' then raise exception 'sin_permiso'; end if;
  if v !~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$' or v ~ '--' then raise exception 'subdominio_invalido'; end if;
  if exists (select 1 from subdominios_reservados where nombre = v) then raise exception 'subdominio_ocupado'; end if;
  if exists (select 1 from negocios where subdominio = v and id <> v_neg) then raise exception 'subdominio_ocupado'; end if;
  update negocios set subdominio = v where id = v_neg;
  return v;
end $$;
revoke execute on function public.cambiar_subdominio(text) from public, anon;
grant execute on function public.cambiar_subdominio(text) to authenticated;

-- ¿Está libre? (para avisar mientras el dueño escribe)
create or replace function public.subdominio_disponible(p_subdominio text) returns boolean
language sql stable security definer set search_path = public as $$
  select lower(trim(coalesce(p_subdominio, ''))) ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$'
     and lower(trim(p_subdominio)) !~ '--'
     and not exists (select 1 from subdominios_reservados where nombre = lower(trim(p_subdominio)))
     and not exists (select 1 from negocios where subdominio = lower(trim(p_subdominio)) and id is distinct from public.mi_negocio())
$$;
revoke execute on function public.subdominio_disponible(text) from public, anon;
grant execute on function public.subdominio_disponible(text) to authenticated;

-- ── Públicas ──
-- A qué dirección pertenece una mesa: con esto los QR viejos (mesamatch.com/m/...) pasan a la dirección del local.
create or replace function public.subdominio_de_mesa(p_codigo text) returns text
language sql stable security definer set search_path = public as $$
  select n.subdominio from mesas m join negocios n on n.id = m.negocio_id where m.codigo = p_codigo
$$;
revoke execute on function public.subdominio_de_mesa(text) from public;
grant execute on function public.subdominio_de_mesa(text) to anon, authenticated;

-- Página de inicio del local (nombre-del-local.mesamatch.com): marca y carta para mirar, sin poder pedir.
create or replace function public.local_publico(p_subdominio text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_neg negocios;
begin
  select * into v_neg from negocios where subdominio = lower(trim(coalesce(p_subdominio, '')));
  if not found then return null; end if;
  if public.situacion_local(v_neg.id) in ('suspendido', 'vencida') then
    return jsonb_build_object('suspendido', true, 'negocio', v_neg.nombre);
  end if;
  return jsonb_build_object(
    'negocio', v_neg.nombre,
    'direccion', v_neg.direccion,
    'logo_url', v_neg.logo_url,
    'color', v_neg.color,
    'portada_url', v_neg.portada_url,
    'portada_tipo', v_neg.portada_tipo,
    'categorias', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'nombre', c.nombre,
        'productos', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'id', p.id, 'nombre', p.nombre, 'descripcion', p.descripcion, 'precio', p.precio, 'foto_url', p.foto_url
          ) order by p.orden, p.nombre), '[]'::jsonb)
          from productos p where p.categoria_id = c.id and p.disponible)
      ) order by c.orden, c.nombre)
      from categorias c where c.negocio_id = v_neg.id
        and exists (select 1 from productos p where p.categoria_id = c.id and p.disponible)), '[]'::jsonb)
  );
end $$;
revoke execute on function public.local_publico(text) from public;
grant execute on function public.local_publico(text) to anon, authenticated;
