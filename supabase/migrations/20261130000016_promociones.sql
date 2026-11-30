-- Promociones que carga cada local en su carta: descuento %, precio especial y "llevá N, pagá M" (2x1, 3x2…).
-- Pueden valer siempre, entre fechas o en días y horarios fijos (happy hour). El precio con promo lo calcula
-- siempre el servidor al crear el pedido; en un 2x1 la unidad gratis queda como una línea aparte a $ 0,
-- así la barra, la cuenta, la caja y los reportes siguen sumando cantidad × precio_unitario sin cambios.

create table public.promociones (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  tipo text not null check (tipo in ('porcentaje', 'precio', 'nxm')),
  valor numeric(12, 2),                 -- porcentaje (1 a 90) o precio especial
  lleva int,                            -- nxm: llevás…
  paga int,                             -- nxm: …pagás
  producto_id uuid references public.productos (id) on delete cascade,
  categoria_id uuid references public.categorias (id) on delete cascade,
  dias int[],                           -- 0 = domingo … 6 = sábado; null = todos los días
  hora_desde time,                      -- null = todo el día
  hora_hasta time,
  desde date,                           -- null = sin fecha de inicio
  hasta date,                           -- null = sin fecha de fin
  activa boolean not null default true,
  creado_at timestamptz not null default now(),
  constraint promo_alcance check ((producto_id is null) <> (categoria_id is null)),
  constraint promo_valores check (
    (tipo = 'porcentaje' and valor between 1 and 90 and lleva is null and paga is null)
    or (tipo = 'precio' and valor >= 0 and lleva is null and paga is null)
    or (tipo = 'nxm' and valor is null and lleva between 2 and 10 and paga between 1 and lleva - 1)),
  constraint promo_horario check ((hora_desde is null) = (hora_hasta is null)),
  constraint promo_fechas check (desde is null or hasta is null or desde <= hasta),
  constraint promo_dias check (dias is null or (cardinality(dias) between 1 and 7 and dias <@ array[0,1,2,3,4,5,6]))
);
create index promociones_negocio on public.promociones (negocio_id);

alter table public.promociones enable row level security;
create policy promociones_ver on public.promociones for select to authenticated using (negocio_id = public.mi_negocio());
create policy promociones_duenio on public.promociones for all to authenticated
  using (negocio_id = public.mi_negocio() and public.mi_rol() = 'duenio')
  with check (negocio_id = public.mi_negocio() and public.mi_rol() = 'duenio');

-- Lo que se aplicó en cada línea del pedido (para la comanda, la cuenta y los reportes).
alter table public.items_pedido
  add column precio_lista numeric(12, 2),                                    -- precio sin promo (null = sin promo)
  add column promo text,                                                     -- nombre de la promo aplicada
  add column promo_id uuid references public.promociones (id) on delete set null;

-- ── ¿La promo vale ahora? (hora de Argentina; un horario que cruza la medianoche también vale) ──
create or replace function public.promo_vigente(p public.promociones) returns boolean
language sql stable set search_path = public as $$
  with ahora as (select (now() at time zone 'America/Argentina/Buenos_Aires') as t)
  select p.activa
    and (p.desde is null or p.desde <= (select t::date from ahora))
    and (p.hasta is null or p.hasta >= (select t::date from ahora))
    and (p.dias is null or extract(dow from (select t from ahora))::int = any(p.dias))
    and (p.hora_desde is null or (
      case when p.hora_desde <= p.hora_hasta
           then (select t::time from ahora) between p.hora_desde and p.hora_hasta
           else (select t::time from ahora) >= p.hora_desde or (select t::time from ahora) <= p.hora_hasta end))
$$;

-- Precio base de un producto con una promo unitaria aplicada (sin contar extras de opciones).
create or replace function public.precio_con_promo(p_precio numeric, p public.promociones) returns numeric
language sql immutable as $$
  select case p.tipo
    when 'porcentaje' then round(p_precio * (100 - p.valor) / 100)
    when 'precio' then least(p.valor, p_precio)
    else p_precio end
$$;

-- Mejor promo unitaria vigente para un producto (la que más descuenta); null si no hay.
create or replace function public.promo_unitaria(p_prod public.productos) returns public.promociones
language sql stable security definer set search_path = public as $$
  select pr.* from promociones pr
   where pr.negocio_id = p_prod.negocio_id and pr.tipo in ('porcentaje', 'precio')
     and (pr.producto_id = p_prod.id or pr.categoria_id = p_prod.categoria_id)
     and public.promo_vigente(pr)
     and public.precio_con_promo(p_prod.precio, pr) < p_prod.precio
   order by public.precio_con_promo(p_prod.precio, pr), pr.creado_at
   limit 1
$$;

-- Mejor promo "llevá N, pagá M" vigente para un producto; null si no hay.
create or replace function public.promo_nxm(p_prod public.productos) returns public.promociones
language sql stable security definer set search_path = public as $$
  select pr.* from promociones pr
   where pr.negocio_id = p_prod.negocio_id and pr.tipo = 'nxm'
     and (pr.producto_id = p_prod.id or pr.categoria_id = p_prod.categoria_id)
     and public.promo_vigente(pr)
   order by (pr.lleva - pr.paga)::numeric / pr.lleva desc, pr.creado_at
   limit 1
$$;

-- Lo que la carta muestra de la promo de un producto. Una promo unitaria tiene prioridad sobre un NxM.
create or replace function public.promo_producto(p_prod public.productos) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u promociones; n promociones;
begin
  u := public.promo_unitaria(p_prod);
  if u.id is not null then
    return jsonb_build_object('id', u.id, 'nombre', u.nombre, 'tipo', u.tipo,
      'precio', public.precio_con_promo(p_prod.precio, u),
      'etiqueta', case when u.tipo = 'porcentaje' then '-' || trim(to_char(u.valor, 'FM990')) || ' %' else 'Precio promo' end);
  end if;
  n := public.promo_nxm(p_prod);
  if n.id is not null then
    return jsonb_build_object('id', n.id, 'nombre', n.nombre, 'tipo', 'nxm', 'lleva', n.lleva, 'paga', n.paga,
      'etiqueta', n.lleva || 'x' || n.paga);
  end if;
  return null;
end $$;

-- Promos vigentes del local, para la franja "Promos de hoy" de la carta.
create or replace function public.promos_vigentes(p_neg uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', pr.id, 'nombre', pr.nombre,
    'etiqueta', case pr.tipo when 'porcentaje' then '-' || trim(to_char(pr.valor, 'FM990')) || ' %'
                             when 'nxm' then pr.lleva || 'x' || pr.paga else 'Precio promo' end,
    'en', coalesce((select p.nombre from productos p where p.id = pr.producto_id),
                   (select c.nombre from categorias c where c.id = pr.categoria_id)),
    'hasta_hora', case when pr.hora_hasta is not null then to_char(pr.hora_hasta, 'HH24:MI') end
  ) order by pr.creado_at), '[]'::jsonb)
  from promociones pr where pr.negocio_id = p_neg and public.promo_vigente(pr)
$$;

-- ── Carga de ítems con promos (la usan los pedidos por QR, del mozo y del mostrador) ──
create or replace function public.cargar_items_pedido(p_neg uuid, p_pedido uuid, p_items jsonb)
returns numeric language plpgsql security definer set search_path = public as $$
declare it jsonb; v_prod productos; v_cant int; v_ids uuid[]; v_n_ok int; v_extra numeric; v_ops jsonb; v_mal text;
        v_promo promociones; v_base numeric; v_nxm uuid;
        g record; l record; v_gratis int; v_k int;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'pedido_vacio'; end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'pedido_muy_grande'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    select * into v_prod from productos where id = (it->>'producto_id')::uuid and negocio_id = p_neg;
    if not found then raise exception 'producto_invalido'; end if;
    if not v_prod.disponible then raise exception 'sin_stock:%', v_prod.nombre; end if;
    v_cant := coalesce((it->>'cantidad')::int, 1);
    if v_cant < 1 or v_cant > 50 then raise exception 'cantidad_invalida'; end if;

    select coalesce(array_agg(distinct (x #>> '{}')::uuid), '{}') into v_ids
      from jsonb_array_elements(coalesce(it->'opciones', '[]')) x;
    select count(*), coalesce(sum(o.precio_extra), 0),
           coalesce(jsonb_agg(jsonb_build_object('grupo', g2.nombre, 'nombre', o.nombre, 'extra', o.precio_extra)
                              order by pg.orden, o.orden, o.nombre), '[]')
      into v_n_ok, v_extra, v_ops
      from opciones o
      join grupos_opciones g2 on g2.id = o.grupo_id
      join producto_grupos pg on pg.grupo_id = o.grupo_id and pg.producto_id = v_prod.id
      where o.id = any(v_ids) and o.disponible;
    if v_n_ok <> coalesce(array_length(v_ids, 1), 0) then raise exception 'opcion_sin_stock'; end if;

    select g2.nombre into v_mal
      from producto_grupos pg join grupos_opciones g2 on g2.id = pg.grupo_id
      where pg.producto_id = v_prod.id
        and (select count(*) from opciones o where o.grupo_id = pg.grupo_id and o.id = any(v_ids))
            not between pg.minimo and pg.maximo
      limit 1;
    if v_mal is not null then raise exception 'opciones_invalidas:%', v_mal; end if;

    -- Promo unitaria (descuento o precio especial): baja el precio base; los extras se cobran igual.
    v_promo := public.promo_unitaria(v_prod);
    if v_promo.id is not null then
      v_base := public.precio_con_promo(v_prod.precio, v_promo);
      insert into items_pedido (negocio_id, pedido_id, producto_id, nombre_producto, cantidad, precio_unitario, opciones, nota,
                                precio_lista, promo, promo_id)
      values (p_neg, p_pedido, v_prod.id, v_prod.nombre, v_cant, v_base + v_extra, v_ops, nullif(left(trim(it->>'nota'), 200), ''),
              v_prod.precio + v_extra, v_promo.nombre, v_promo.id);
    else
      -- Sin promo unitaria: se marca el NxM que le corresponde (se resuelve al final, con todo el pedido).
      v_nxm := (public.promo_nxm(v_prod)).id;
      insert into items_pedido (negocio_id, pedido_id, producto_id, nombre_producto, cantidad, precio_unitario, opciones, nota, promo_id)
      values (p_neg, p_pedido, v_prod.id, v_prod.nombre, v_cant, v_prod.precio + v_extra, v_ops, nullif(left(trim(it->>'nota'), 200), ''),
              v_nxm);
    end if;
  end loop;

  -- "Llevá N, pagá M": por cada promo, de cada N unidades del pedido salen gratis las N−M más baratas.
  -- La parte gratis queda como una línea aparte a $ 0 con el nombre de la promo.
  for g in
    select pr.id, pr.nombre, pr.lleva, pr.paga, sum(i.cantidad)::int as unidades
      from items_pedido i join promociones pr on pr.id = i.promo_id
     where i.pedido_id = p_pedido and pr.tipo = 'nxm' and i.precio_lista is null
     group by pr.id, pr.nombre, pr.lleva, pr.paga
  loop
    v_gratis := (g.unidades / g.lleva) * (g.lleva - g.paga);
    for l in
      select * from items_pedido where pedido_id = p_pedido and promo_id = g.id and precio_lista is null
       order by precio_unitario, id
    loop
      exit when v_gratis <= 0;
      v_k := least(v_gratis, l.cantidad);
      if v_k = l.cantidad then
        update items_pedido set precio_lista = precio_unitario, precio_unitario = 0, promo = g.nombre where id = l.id;
      else
        update items_pedido set cantidad = cantidad - v_k where id = l.id;
        insert into items_pedido (negocio_id, pedido_id, producto_id, nombre_producto, cantidad, precio_unitario, opciones, nota,
                                  precio_lista, promo, promo_id)
        values (l.negocio_id, l.pedido_id, l.producto_id, l.nombre_producto, v_k, 0, l.opciones, l.nota,
                l.precio_unitario, g.nombre, g.id);
      end if;
      v_gratis := v_gratis - v_k;
    end loop;
  end loop;
  -- Las líneas que no entraron en la promo NxM no llevan la marca.
  update items_pedido set promo_id = null where pedido_id = p_pedido and precio_lista is null and promo_id is not null;

  return (select coalesce(sum(cantidad * precio_unitario), 0) from items_pedido where pedido_id = p_pedido);
end $$;
revoke execute on function public.cargar_items_pedido(uuid, uuid, jsonb) from public, anon, authenticated;

-- ── Pedido por QR o del mozo: usa la misma carga de ítems (con promos) que el mostrador ──
create or replace function public.crear_pedido_interno(p_codigo text, p_items jsonb, p_origen text default 'qr')
returns uuid language plpgsql security definer set search_path = public as $$
declare v_mesa mesas; v_cuenta uuid; v_pedido uuid; v_total numeric;
begin
  if p_origen not in ('qr', 'mozo') then raise exception 'origen_invalido'; end if;
  if p_origen = 'mozo' and public.mi_negocio() is null then raise exception 'sin_permiso'; end if;
  select * into v_mesa from mesas where codigo = p_codigo and activa for update;
  if not found then raise exception 'mesa_invalida'; end if;
  if p_origen = 'mozo' and v_mesa.negocio_id <> public.mi_negocio() then raise exception 'sin_permiso'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'pedido_vacio'; end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'pedido_muy_grande'; end if;

  -- Antispam: máximo 5 pedidos por mesa cada 2 minutos desde el QR.
  if p_origen = 'qr' and (select count(*) from pedidos where mesa_id = v_mesa.id
      and creado_at > now() - interval '2 minutes') >= 5 then
    raise exception 'demasiados_pedidos';
  end if;

  select id into v_cuenta from cuentas where mesa_id = v_mesa.id and cerrada_at is null;
  if v_cuenta is null then
    insert into cuentas (negocio_id, mesa_id) values (v_mesa.negocio_id, v_mesa.id) returning id into v_cuenta;
  end if;

  insert into pedidos (negocio_id, mesa_id, cuenta_id, numero_mesa, origen)
  values (v_mesa.negocio_id, v_mesa.id, v_cuenta, v_mesa.numero, p_origen) returning id into v_pedido;

  v_total := public.cargar_items_pedido(v_mesa.negocio_id, v_pedido, p_items);

  update pedidos set total = v_total where id = v_pedido;
  update mesas set estado = case when estado = 'libre' then 'ocupada' else estado end where id = v_mesa.id;
  return v_pedido;
end $$;
revoke execute on function public.crear_pedido_interno(text, jsonb, text) from public, anon, authenticated;

-- ── Cartas (QR y mostrador) con la promo de cada producto y las promos vigentes ──
create or replace function public.carta_productos(p_neg uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'nombre', c.nombre,
      'productos', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', p.id, 'nombre', p.nombre, 'descripcion', p.descripcion, 'precio', p.precio, 'foto_url', p.foto_url,
          'promo', public.promo_producto(p),
          'grupos', (
            select coalesce(jsonb_agg(jsonb_build_object(
              'id', g.id, 'nombre', g.nombre, 'minimo', pg.minimo, 'maximo', pg.maximo,
              'opciones', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'nombre', o.nombre, 'precio_extra', o.precio_extra)
                            order by o.orden, o.nombre), '[]'::jsonb)
                           from opciones o where o.grupo_id = g.id and o.disponible)
            ) order by pg.orden, g.nombre), '[]'::jsonb)
            from producto_grupos pg join grupos_opciones g on g.id = pg.grupo_id
            where pg.producto_id = p.id)
        ) order by p.orden, p.nombre), '[]'::jsonb)
        from productos p
        where p.categoria_id = c.id and p.disponible
          and not exists (
            select 1 from producto_grupos pg where pg.producto_id = p.id and pg.minimo > 0
              and (select count(*) from opciones o where o.grupo_id = pg.grupo_id and o.disponible) < pg.minimo))
    ) order by c.orden, c.nombre)
    from categorias c where c.negocio_id = p_neg), '[]'::jsonb)
$$;
revoke execute on function public.carta_productos(uuid) from public, anon, authenticated;

create or replace function public.carta_mesa_interna(p_codigo text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_mesa mesas; v_neg negocios;
begin
  select * into v_mesa from mesas where codigo = p_codigo and activa;
  if not found then return null; end if;
  select * into v_neg from negocios where id = v_mesa.negocio_id;
  return jsonb_build_object(
    'negocio', v_neg.nombre,
    'logo_url', v_neg.logo_url,
    'color', v_neg.color,
    'portada_url', v_neg.portada_url,
    'portada_tipo', v_neg.portada_tipo,
    'mesa', v_mesa.numero,
    'promos', public.promos_vigentes(v_neg.id),
    'categorias', public.carta_productos(v_neg.id));
end $$;
revoke execute on function public.carta_mesa_interna(text) from public, anon, authenticated;

create or replace function public.carta_mostrador()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_neg negocios;
begin
  select * into v_neg from negocios where id = public.mi_negocio();
  if not found then raise exception 'sin_permiso'; end if;
  return jsonb_build_object(
    'negocio', v_neg.nombre,
    'logo_url', v_neg.logo_url,
    'color', v_neg.color,
    'promos', public.promos_vigentes(v_neg.id),
    'categorias', public.carta_productos(v_neg.id));
end $$;

revoke execute on function public.promo_vigente(public.promociones) from public, anon;
revoke execute on function public.promo_unitaria(public.productos) from public, anon, authenticated;
revoke execute on function public.promo_nxm(public.productos) from public, anon, authenticated;
revoke execute on function public.promo_producto(public.productos) from public, anon, authenticated;
revoke execute on function public.promos_vigentes(uuid) from public, anon, authenticated;
grant execute on function public.promo_vigente(public.promociones) to authenticated;
