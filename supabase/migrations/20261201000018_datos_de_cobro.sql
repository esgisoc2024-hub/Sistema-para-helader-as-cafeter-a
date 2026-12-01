-- Datos para que los dueños de los locales le paguen el plan a Mesa Match a mano: alias/CVU de Mercado Pago
-- y transferencia bancaria. Los carga la administradora en /admin → Cobros y el dueño los ve en "Mi plan".
-- (El débito automático por Mercado Pago sigue igual; esto es la alternativa manual.)

create table public.datos_cobro (
  id int primary key default 1 check (id = 1),
  mp_alias text not null default '' check (length(mp_alias) <= 60),
  mp_cvu text not null default '' check (mp_cvu = '' or mp_cvu ~ '^[0-9]{22}$'),
  mp_titular text not null default '' check (length(mp_titular) <= 100),
  banco_nombre text not null default '' check (length(banco_nombre) <= 60),
  banco_titular text not null default '' check (length(banco_titular) <= 100),
  banco_cuit text not null default '' check (banco_cuit = '' or banco_cuit ~ '^[0-9]{11}$'),
  banco_cbu text not null default '' check (banco_cbu = '' or banco_cbu ~ '^[0-9]{22}$'),
  banco_alias text not null default '' check (length(banco_alias) <= 60),
  comprobante_whatsapp text not null default '' check (comprobante_whatsapp = '' or comprobante_whatsapp ~ '^[0-9]{8,15}$'),
  nota text not null default '' check (length(nota) <= 500),
  actualizado_at timestamptz not null default now()
);
insert into public.datos_cobro (id) values (1);
alter table public.datos_cobro enable row level security; -- sin políticas: se lee y se guarda por funciones

-- La administradora los lee y los guarda.
create or replace function public.admin_datos_cobro() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'sin_permiso'; end if;
  return (select to_jsonb(d) - 'id' from datos_cobro d where id = 1);
end $$;

create or replace function public.admin_guardar_datos_cobro(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare solo_numeros text := '[^0-9]';
begin
  if not public.es_admin() then raise exception 'sin_permiso'; end if;
  update datos_cobro set
    mp_alias = trim(coalesce(p->>'mp_alias', '')),
    mp_cvu = regexp_replace(coalesce(p->>'mp_cvu', ''), solo_numeros, '', 'g'),
    mp_titular = trim(coalesce(p->>'mp_titular', '')),
    banco_nombre = trim(coalesce(p->>'banco_nombre', '')),
    banco_titular = trim(coalesce(p->>'banco_titular', '')),
    banco_cuit = regexp_replace(coalesce(p->>'banco_cuit', ''), solo_numeros, '', 'g'),
    banco_cbu = regexp_replace(coalesce(p->>'banco_cbu', ''), solo_numeros, '', 'g'),
    banco_alias = trim(coalesce(p->>'banco_alias', '')),
    comprobante_whatsapp = regexp_replace(coalesce(p->>'comprobante_whatsapp', ''), solo_numeros, '', 'g'),
    nota = trim(coalesce(p->>'nota', '')),
    actualizado_at = now()
  where id = 1;
end $$;

-- El dueño de un local (o la administradora) los ve para pagar. El personal del local no.
create or replace function public.datos_cobro() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.mi_rol() = 'duenio' or public.es_admin()) then raise exception 'sin_permiso'; end if;
  return (select to_jsonb(d) - 'id' - 'actualizado_at' from datos_cobro d where id = 1);
end $$;

revoke execute on function public.admin_datos_cobro() from public, anon;
revoke execute on function public.admin_guardar_datos_cobro(jsonb) from public, anon;
revoke execute on function public.datos_cobro() from public, anon;
grant execute on function public.admin_datos_cobro() to authenticated;
grant execute on function public.admin_guardar_datos_cobro(jsonb) to authenticated;
grant execute on function public.datos_cobro() to authenticated;
