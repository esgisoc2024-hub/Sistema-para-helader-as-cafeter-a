-- Tope de intentos al código del equipo (unirse_a_negocio).
-- Antes se podían probar códigos sin límite. Ahora: 5 códigos erróneos cada 15 minutos por cuenta y 300 cada 10 minutos entre todas.
-- IMPORTANTE: aplicar DESPUÉS de publicar la app que trata "sin dato" como "código inexistente" (src/app/bienvenida/page.tsx).
-- Con un código inexistente la función devuelve null en vez de lanzar error: un error desharía el intento recién anotado
-- (Postgres revierte todo lo de la llamada) y el tope no contaría nada.

-- ── Intentos fallidos de unirse con un código ──
create table public.union_intentos (
  id bigint generated always as identity primary key,
  usuario_id uuid not null,
  intentado_at timestamptz not null default now()
);
create index union_intentos_usuario on public.union_intentos (usuario_id, intentado_at desc);
create index union_intentos_fecha on public.union_intentos (intentado_at desc);
alter table public.union_intentos enable row level security; -- sin políticas: solo la usa unirse_a_negocio
revoke all on public.union_intentos from public, anon, authenticated;

-- Con un código inexistente NO se lanza error: devuelve null. Un error desharía el intento recién anotado
-- (Postgres revierte todo lo de la llamada) y el límite no contaría nada. La pantalla trata null como "código inexistente".
-- Cuando se pasa del límite sí se lanza 'demasiados_intentos'.
create or replace function public.unirse_a_negocio(p_codigo text, p_mi_nombre text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_neg uuid;
begin
  if auth.uid() is null then raise exception 'no_autenticado'; end if;
  if exists (select 1 from usuarios where id = auth.uid()) then raise exception 'ya_tiene_negocio'; end if;

  -- Máximo 5 códigos erróneos cada 15 minutos por cuenta, y 300 cada 10 minutos entre todas (adivinanza repartida).
  if (select count(*) from union_intentos where usuario_id = auth.uid() and intentado_at > now() - interval '15 minutes') >= 5
     or (select count(*) from union_intentos where intentado_at > now() - interval '10 minutes') >= 300 then
    raise exception 'demasiados_intentos';
  end if;

  select id into v_neg from negocios where codigo_equipo = upper(trim(p_codigo));
  if v_neg is null then
    delete from union_intentos where intentado_at < now() - interval '1 day';
    insert into union_intentos (usuario_id) values (auth.uid());
    return null;
  end if;

  -- Entra como mozo; el dueño puede cambiarle el rol desde el panel.
  insert into usuarios (id, negocio_id, nombre, rol) values (auth.uid(), v_neg, trim(p_mi_nombre), 'mozo');
  return v_neg;
end $$;
