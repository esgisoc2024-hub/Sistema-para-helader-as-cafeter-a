-- Módulo 6: stock con recetas opcionales (plan PRO = 'premium' en la base).
-- Insumos con cantidad y mínimo; recetas por producto que descuentan al vender (y devuelven si se cancela el pedido);
-- compras a proveedores que suman stock, actualizan el costo y crean el gasto; conteos y ajustes con historial.
-- Aditiva: no cambia tablas existentes. Para volver atrás: supabase/revertir/20261211000036_stock.sql

-- ── Insumos ──
create table if not exists public.insumos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 80),
  unidad text not null default 'unidad' check (unidad in ('unidad', 'kg', 'g', 'litro', 'ml', 'paquete', 'caja')),
  stock numeric(14, 3) not null default 0,
  minimo numeric(14, 3) not null default 0 check (minimo >= 0),
  costo numeric(12, 2) not null default 0 check (costo >= 0), -- por unidad
  proveedor_id uuid references public.proveedores (id) on delete set null,
  activo boolean not null default true,
  creado_at timestamptz not null default now(),
  actualizado_at timestamptz not null default now()
);
create unique index if not exists insumos_nombre on public.insumos (negocio_id, lower(trim(nombre)));

-- ── Recetas: cuánto de cada insumo lleva un producto (en la unidad del insumo) ──
create table if not exists public.recetas (
  producto_id uuid not null references public.productos (id) on delete cascade,
  insumo_id uuid not null references public.insumos (id) on delete cascade,
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  cantidad numeric(14, 3) not null check (cantidad > 0 and cantidad <= 100000),
  primary key (producto_id, insumo_id)
);
create index if not exists recetas_insumo on public.recetas (insumo_id);

-- ── Historial: cada cambio de stock queda anotado ──
create table if not exists public.stock_movimientos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  insumo_id uuid not null references public.insumos (id) on delete cascade,
  tipo text not null check (tipo in ('compra', 'venta', 'anulacion', 'ajuste', 'conteo')),
  cantidad numeric(14, 3) not null,          -- positivo entra, negativo sale
  stock_despues numeric(14, 3) not null,
  costo numeric(12, 2),
  pedido_id uuid references public.pedidos (id) on delete set null,
  gasto_id uuid references public.gastos (id) on delete set null,
  nota text check (length(nota) <= 200),
  usuario_id uuid default auth.uid(),
  creado_at timestamptz not null default now()
);
create index if not exists stock_mov_insumo on public.stock_movimientos (insumo_id, creado_at desc);
create index if not exists stock_mov_pedido on public.stock_movimientos (pedido_id) where pedido_id is not null;

-- ── Permisos: solo dueño con PRO (puede_administrar). El stock solo cambia por las funciones de abajo. ──
alter table public.insumos enable row level security;
alter table public.recetas enable row level security;
alter table public.stock_movimientos enable row level security;
revoke all on public.insumos, public.recetas, public.stock_movimientos from anon, authenticated;
grant select, delete on public.insumos to authenticated;
grant insert (negocio_id, nombre, unidad, minimo, costo, proveedor_id, activo) on public.insumos to authenticated;
grant update (nombre, unidad, minimo, costo, proveedor_id, activo, actualizado_at) on public.insumos to authenticated;
grant select on public.recetas, public.stock_movimientos to authenticated;
create policy insumos_admin on public.insumos for all to authenticated
  using (negocio_id = public.mi_negocio() and public.puede_administrar())
  with check (negocio_id = public.mi_negocio() and public.puede_administrar()
              and (proveedor_id is null or exists (select 1 from public.proveedores p where p.id = proveedor_id and p.negocio_id = public.mi_negocio())));
create policy recetas_admin on public.recetas for select to authenticated
  using (negocio_id = public.mi_negocio() and public.puede_administrar());
create policy stock_mov_admin on public.stock_movimientos for select to authenticated
  using (negocio_id = public.mi_negocio() and public.puede_administrar());

-- ¿Este local usa stock? Solo PRO y al día.
create or replace function public.stock_disponible(p_negocio uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.plan_vigente(p_negocio) = 'premium'
     and public.situacion_local(p_negocio) not in ('vencida', 'suspendido')
$$;

-- Mueve el stock de un insumo y lo anota. Uso interno.
create or replace function public.stock_mover(p_insumo uuid, p_delta numeric, p_tipo text, p_pedido uuid default null,
  p_gasto uuid default null, p_nota text default null, p_costo numeric default null)
returns numeric language plpgsql security definer set search_path = public as $$
declare v_neg uuid; v_stock numeric;
begin
  update insumos set stock = stock + p_delta, actualizado_at = now() where id = p_insumo
  returning negocio_id, stock into v_neg, v_stock;
  if v_neg is null then raise exception 'insumo_invalido'; end if;
  insert into stock_movimientos (negocio_id, insumo_id, tipo, cantidad, stock_despues, costo, pedido_id, gasto_id, nota)
  values (v_neg, p_insumo, p_tipo, p_delta, v_stock, p_costo, p_pedido, p_gasto, nullif(left(trim(coalesce(p_nota, '')), 200), ''));
  return v_stock;
end $$;

-- Costo del producto según su receta → Precios y márgenes (producto_costos).
create or replace function public.stock_recalcular_costo(p_producto uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_costo numeric; v_neg uuid;
begin
  select sum(r.cantidad * i.costo), max(r.negocio_id::text)::uuid into v_costo, v_neg
    from recetas r join insumos i on i.id = r.insumo_id where r.producto_id = p_producto;
  if v_neg is null then return; end if;
  insert into producto_costos (producto_id, negocio_id, costo) values (p_producto, v_neg, round(v_costo, 2))
  on conflict (producto_id) do update set costo = excluded.costo, updated_at = now();
end $$;

-- ── Al vender: descuenta la receta (no frena la venta aunque quede en negativo) ──
create or replace function public.tg_stock_venta() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if new.producto_id is null or not public.stock_disponible(new.negocio_id) then return new; end if;
  for r in select insumo_id, cantidad from recetas where producto_id = new.producto_id loop
    perform public.stock_mover(r.insumo_id, -(r.cantidad * new.cantidad), 'venta', new.pedido_id);
  end loop;
  return new;
end $$;
drop trigger if exists stock_venta on public.items_pedido;
create trigger stock_venta after insert on public.items_pedido for each row execute function public.tg_stock_venta();

-- ── Pedido cancelado: devuelve lo descontado ──
create or replace function public.tg_stock_anulacion() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if new.estado = 'cancelado' and old.estado is distinct from 'cancelado' then
    for r in select insumo_id, sum(cantidad) total from stock_movimientos
              where pedido_id = new.id and tipo in ('venta', 'anulacion') group by insumo_id having sum(cantidad) <> 0 loop
      perform public.stock_mover(r.insumo_id, -r.total, 'anulacion', new.id, null, 'Pedido cancelado');
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists stock_anulacion on public.pedidos;
create trigger stock_anulacion after update of estado on public.pedidos for each row execute function public.tg_stock_anulacion();

-- ── Funciones para el panel (dueño con PRO) ──
create or replace function public.stock_permiso() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v_neg uuid := public.mi_negocio();
begin
  if v_neg is null or not public.puede_administrar() or not public.stock_disponible(v_neg) then raise exception 'sin_permiso'; end if;
  return v_neg;
end $$;

-- Conteo: "hay X" (p_es_conteo) o ajuste: "sumá/restá X" (mermas, roturas).
create or replace function public.stock_ajustar(p_insumo uuid, p_cantidad numeric, p_es_conteo boolean, p_nota text default null)
returns numeric language plpgsql security definer set search_path = public as $$
declare v_neg uuid := public.stock_permiso(); i insumos;
begin
  select * into i from insumos where id = p_insumo and negocio_id = v_neg for update;
  if i.id is null then raise exception 'insumo_invalido'; end if;
  if p_cantidad is null or abs(p_cantidad) > 10000000 or (p_es_conteo and p_cantidad < 0) then raise exception 'cantidad_invalida'; end if;
  if p_es_conteo then
    if p_cantidad = i.stock then return i.stock; end if;
    return public.stock_mover(i.id, p_cantidad - i.stock, 'conteo', null, null, coalesce(p_nota, 'Conteo'));
  end if;
  if p_cantidad = 0 then raise exception 'cantidad_invalida'; end if;
  return public.stock_mover(i.id, p_cantidad, 'ajuste', null, null, p_nota);
end $$;

-- Receta de un producto: reemplaza la anterior. p_items = [{"insumo_id": "...", "cantidad": 0.3}, ...]; [] la borra.
create or replace function public.receta_guardar(p_producto uuid, p_items jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_neg uuid := public.stock_permiso(); it jsonb;
begin
  if not exists (select 1 from productos where id = p_producto and negocio_id = v_neg) then raise exception 'producto_invalido'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 40 then raise exception 'receta_invalida'; end if;
  delete from recetas where producto_id = p_producto;
  for it in select * from jsonb_array_elements(p_items) loop
    if not exists (select 1 from insumos where id = (it->>'insumo_id')::uuid and negocio_id = v_neg) then raise exception 'insumo_invalido'; end if;
    if coalesce((it->>'cantidad')::numeric, 0) <= 0 or (it->>'cantidad')::numeric > 100000 then raise exception 'cantidad_invalida'; end if;
    insert into recetas (producto_id, insumo_id, negocio_id, cantidad)
    values (p_producto, (it->>'insumo_id')::uuid, v_neg, (it->>'cantidad')::numeric)
    on conflict (producto_id, insumo_id) do update set cantidad = recetas.cantidad + excluded.cantidad;
  end loop;
  perform public.stock_recalcular_costo(p_producto);
end $$;

-- Compra a un proveedor: suma stock, actualiza el costo por unidad, recalcula el costo de los productos
-- y crea el gasto en Cuentas por pagar (vence según el plazo del proveedor).
-- p_items = [{"insumo_id": "...", "cantidad": 20, "costo": 1500}, ...] (costo por unidad, opcional)
create or replace function public.stock_compra(p_proveedor uuid, p_fecha date, p_items jsonb, p_nota text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_neg uuid := public.stock_permiso(); it jsonb; i insumos; v_cant numeric; v_costo numeric;
  v_total numeric := 0; v_detalle text := ''; v_gasto uuid; v_prov proveedores; r record;
begin
  if p_proveedor is not null then
    select * into v_prov from proveedores where id = p_proveedor and negocio_id = v_neg;
    if v_prov.id is null then raise exception 'proveedor_invalido'; end if;
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 60 then raise exception 'compra_invalida'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    select * into i from insumos where id = (it->>'insumo_id')::uuid and negocio_id = v_neg;
    if i.id is null then raise exception 'insumo_invalido'; end if;
    v_cant := (it->>'cantidad')::numeric;
    v_costo := nullif(it->>'costo', '')::numeric;
    if v_cant is null or v_cant <= 0 or v_cant > 10000000 or (v_costo is not null and (v_costo < 0 or v_costo > 100000000)) then
      raise exception 'cantidad_invalida';
    end if;
    v_total := v_total + v_cant * coalesce(v_costo, i.costo);
    v_detalle := v_detalle || case when v_detalle = '' then '' else ', ' end || trim(to_char(v_cant, 'FM999999990.###')) || ' ' || i.unidad || ' ' || i.nombre;
  end loop;

  if v_total > 0 then
    insert into gastos (negocio_id, categoria, concepto, monto, fecha, proveedor_id)
    values (v_neg, 'proveedores', left('Compra: ' || coalesce(nullif(trim(p_nota), ''), v_detalle), 120), round(v_total, 2),
            coalesce(p_fecha, (now() at time zone 'America/Argentina/Buenos_Aires')::date), p_proveedor)
    returning id into v_gasto;
  end if;

  for it in select * from jsonb_array_elements(p_items) loop
    v_cant := (it->>'cantidad')::numeric;
    v_costo := nullif(it->>'costo', '')::numeric;
    if v_costo is not null then
      update insumos set costo = v_costo, proveedor_id = coalesce(proveedor_id, p_proveedor), actualizado_at = now()
       where id = (it->>'insumo_id')::uuid;
    end if;
    perform public.stock_mover((it->>'insumo_id')::uuid, v_cant, 'compra', null, v_gasto, v_prov.nombre, v_costo);
  end loop;

  for r in select distinct re.producto_id from recetas re
            where re.insumo_id in (select (x->>'insumo_id')::uuid from jsonb_array_elements(p_items) x) loop
    perform public.stock_recalcular_costo(r.producto_id);
  end loop;
  return v_gasto;
end $$;

-- Al cambiar el costo de un insumo a mano, se recalcula el costo de los productos que lo usan.
create or replace function public.tg_insumo_costo() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if new.costo is distinct from old.costo then
    for r in select producto_id from recetas where insumo_id = new.id loop
      perform public.stock_recalcular_costo(r.producto_id);
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists insumo_costo on public.insumos;
create trigger insumo_costo after update of costo on public.insumos for each row execute function public.tg_insumo_costo();

revoke execute on function public.stock_disponible(uuid), public.stock_mover(uuid, numeric, text, uuid, uuid, text, numeric),
  public.stock_recalcular_costo(uuid), public.tg_stock_venta(), public.tg_stock_anulacion(), public.tg_insumo_costo(),
  public.stock_permiso() from public, anon, authenticated;
revoke execute on function public.stock_ajustar(uuid, numeric, boolean, text), public.receta_guardar(uuid, jsonb),
  public.stock_compra(uuid, date, jsonb, text) from public, anon;
grant execute on function public.stock_ajustar(uuid, numeric, boolean, text), public.receta_guardar(uuid, jsonb),
  public.stock_compra(uuid, date, jsonb, text) to authenticated;
