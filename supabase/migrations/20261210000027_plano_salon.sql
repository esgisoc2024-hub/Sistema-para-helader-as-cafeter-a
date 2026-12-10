-- Plano del salón: el dueño crea sectores (Salón, Vereda, Terraza…) y ubica cada mesa en su lugar real,
-- cuadrada o redonda. El mozo ve ese plano con el estado de cada mesa en vivo.
-- Las mesas sin sector o sin lugar en el plano siguen apareciendo en la lista de siempre.

create table public.sectores (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 40),
  orden int not null default 0,
  creado_at timestamptz not null default now()
);
create index sectores_negocio on public.sectores (negocio_id, orden);

alter table public.sectores enable row level security;
create policy sectores_ver on public.sectores for select to authenticated using (negocio_id = public.mi_negocio());
create policy sectores_duenio on public.sectores for all to authenticated
  using (negocio_id = public.mi_negocio() and public.mi_rol() = 'duenio')
  with check (negocio_id = public.mi_negocio() and public.mi_rol() = 'duenio');

-- Lugar de la mesa en una grilla de 40 columnas x 30 filas (cada casillero es una mesa).
alter table public.mesas
  add column sector_id uuid references public.sectores (id) on delete set null,
  add column pos_x int check (pos_x between 0 and 39),
  add column pos_y int check (pos_y between 0 and 29),
  add column forma text not null default 'cuadrada' check (forma in ('cuadrada', 'redonda')),
  add column nombre text check (length(trim(nombre)) between 1 and 30);

-- Un sector de otro local no se puede asignar a una mesa.
create function public.mesa_sector_del_local() returns trigger language plpgsql as $$
begin
  if new.sector_id is not null and not exists (
    select 1 from public.sectores s where s.id = new.sector_id and s.negocio_id = new.negocio_id
  ) then
    raise exception 'sector_invalido';
  end if;
  return new;
end $$;
create trigger mesas_sector_del_local before insert or update of sector_id on public.mesas
  for each row execute function public.mesa_sector_del_local();
