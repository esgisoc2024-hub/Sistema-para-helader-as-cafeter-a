-- Mostrador completo (módulo 1): transferencia y pago en dos medios, descuento y cupón del Club,
-- "come acá" / "para llevar" / "delivery" con los datos del cliente, botones de lo más vendido
-- y, en los locales con caja (Premium), caja abierta para vender.
-- Todo es aditivo: no borra datos ni columnas. Para volver atrás: supabase/revertir/20261211000029_mostrador_completo.sql
-- La función vieja venta_mostrador sigue andando igual, así la pantalla anterior no se rompe mientras se publica.

-- ── Transferencia como medio de pago (se mantiene 'fiado' por las ventas viejas) ──
alter table public.pagos drop constraint if exists pagos_medio_check;
alter table public.pagos add constraint pagos_medio_check
  check (medio in ('efectivo', 'qr', 'tarjeta', 'transferencia', 'fiado'));

-- ── Datos nuevos del pedido de mostrador (todos opcionales: los pedidos de mesa los dejan vacíos) ──
alter table public.pedidos
  add column if not exists entrega text check (entrega in ('aca', 'llevar', 'delivery')),
  add column if not exists descuento numeric(12, 2) not null default 0 check (descuento >= 0),
  add column if not exists descuento_motivo text check (length(descuento_motivo) <= 80),
  add column if not exists cliente_nombre text check (length(trim(cliente_nombre)) between 1 and 60),
  add column if not exists cliente_telefono text check (cliente_telefono ~ '^\+?[0-9]{8,15}$'),
  add column if not exists cliente_direccion text check (length(trim(cliente_direccion)) between 1 and 160),
  add column if not exists salio_at timestamptz;
-- Un delivery siempre tiene a quién y adónde llevarlo.
alter table public.pedidos drop constraint if exists pedidos_delivery_datos;
alter table public.pedidos add constraint pedidos_delivery_datos check (
  entrega is distinct from 'delivery' or (cliente_nombre is not null and cliente_telefono is not null and cliente_direccion is not null));

-- ── ¿Este local usa caja? (la caja es de Premium; en Básico se vende sin caja como hasta ahora) ──
create or replace function public.usa_caja(p_negocio uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.plan_vigente(p_negocio) = 'premium' and public.situacion_local(p_negocio) not in ('vencida', 'suspendido')
$$;
revoke execute on function public.usa_caja(uuid) from public, anon, authenticated;

-- Cualquiera del equipo puede abrir la caja desde el mostrador (cerrarla y ver el arqueo sigue siendo del dueño).
create or replace function public.abrir_caja_mostrador(p_monto_inicial numeric)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_neg uuid := public.mi_negocio(); v_id uuid;
begin
  if v_neg is null or not public.usa_caja(v_neg) then raise exception 'sin_permiso'; end if;
  if coalesce(p_monto_inicial, 0) < 0 or coalesce(p_monto_inicial, 0) > 100000000 then raise exception 'monto_invalido'; end if;
  perform pg_advisory_xact_lock(hashtext('caja:' || v_neg::text));
  if exists (select 1 from cajas where negocio_id = v_neg and cerrada_at is null) then raise exception 'caja_ya_abierta'; end if;
  insert into cajas (negocio_id, abierta_por, monto_inicial) values (v_neg, auth.uid(), coalesce(p_monto_inicial, 0))
    returning id into v_id;
  return v_id;
end $$;

-- ── Carta del mostrador: lo mismo de antes + lo más vendido, estado de la caja y si hay Club ──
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
    'usa_caja', public.usa_caja(v_neg.id),
    'caja_abierta', exists (select 1 from cajas where negocio_id = v_neg.id and cerrada_at is null),
    'club', public.club_disponible(v_neg.id),
    -- Los 8 productos más vendidos de los últimos 30 días (para los botones rápidos).
    'mas_vendidos', coalesce((
      select jsonb_agg(x.producto_id order by x.unidades desc) from (
        select i.producto_id, sum(i.cantidad) unidades
          from items_pedido i join pedidos p on p.id = i.pedido_id
         where p.negocio_id = v_neg.id and p.estado <> 'cancelado' and p.creado_at > now() - interval '30 days'
           and i.producto_id is not null
         group by i.producto_id order by 2 desc limit 8) x), '[]'::jsonb),
    'categorias', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'nombre', c.nombre,
        'productos', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'id', p.id, 'nombre', p.nombre, 'descripcion', p.descripcion, 'precio', p.precio, 'foto_url', p.foto_url,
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
      from categorias c where c.negocio_id = v_neg.id), '[]'::jsonb)
  );
end $$;

-- ── Cupones del Club en el mostrador ──
-- Mira un código sin canjearlo (para mostrarle al cajero qué beneficio es). Cualquiera del equipo de un local con Club.
create or replace function public.club_revisar_cupon(p_codigo text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_neg uuid := public.mi_negocio(); c club_config; v_cod text; s club_socios;
begin
  if v_neg is null then raise exception 'sin_permiso'; end if;
  if not public.club_disponible(v_neg) then return jsonb_build_object('ok', false, 'motivo', 'sin_club'); end if;
  c := public.club_config_de(v_neg);
  v_cod := upper(trim(coalesce(p_codigo, '')));
  if v_cod = c.promo_codigo then
    if c.promo_vence is not null and c.promo_vence < current_date then return jsonb_build_object('ok', false, 'motivo', 'vencido'); end if;
    return jsonb_build_object('ok', true, 'tipo', 'promo', 'texto', c.promo, 'codigo', v_cod);
  end if;
  if v_cod like 'PREMIO-%' then
    select * into s from club_socios where negocio_id = v_neg and codigo = substr(v_cod, 8);
    if found then
      if s.sellos < c.sellos_meta then
        return jsonb_build_object('ok', false, 'motivo', 'incompleta', 'nombre', s.nombre, 'sellos', s.sellos, 'meta', c.sellos_meta);
      end if;
      return jsonb_build_object('ok', true, 'tipo', 'premio', 'texto', c.premio, 'nombre', s.nombre, 'codigo', v_cod);
    end if;
  end if;
  return jsonb_build_object('ok', false, 'motivo', 'no_existe');
end $$;

-- Canjea el cupón dentro de la venta (si la venta falla, el cupón no queda usado). Solo la llaman otras funciones.
create or replace function public.club_canjear_en_venta(p_neg uuid, p_codigo text) returns text
language plpgsql security definer set search_path = public as $$
declare c club_config; v_cod text; s club_socios;
begin
  if not public.club_disponible(p_neg) then raise exception 'cupon_invalido'; end if;
  c := public.club_config_de(p_neg);
  v_cod := upper(trim(coalesce(p_codigo, '')));
  if v_cod = c.promo_codigo then
    if c.promo_vence is not null and c.promo_vence < current_date then raise exception 'cupon_vencido'; end if;
    insert into club_canjes (negocio_id, tipo, codigo, usuario_id) values (p_neg, 'promo', v_cod, auth.uid());
    return v_cod;
  end if;
  if v_cod like 'PREMIO-%' then
    select * into s from club_socios where negocio_id = p_neg and codigo = substr(v_cod, 8) for update;
    if found then
      if s.sellos < c.sellos_meta then raise exception 'tarjeta_incompleta'; end if;
      update club_socios set sellos = sellos - c.sellos_meta where id = s.id;
      insert into club_canjes (negocio_id, socio_id, tipo, codigo, usuario_id) values (p_neg, s.id, 'premio', v_cod, auth.uid());
      return v_cod;
    end if;
  end if;
  raise exception 'cupon_invalido';
end $$;
revoke execute on function public.club_canjear_en_venta(uuid, text) from public, anon, authenticated;

-- ── Cobrar en el mostrador ──
-- p_items: igual que antes. p_pagos: [{ "medio": "efectivo", "monto": 5000 }, ...] (1 o 2 medios distintos, suman el total).
-- p_entrega: 'aca' | 'llevar' | 'delivery'. p_cliente: { "nombre", "telefono", "direccion" } (delivery: los tres).
-- p_descuento: pesos a descontar del subtotal. p_cupon: código del Club (opcional).
create or replace function public.cobrar_mostrador(
  p_items jsonb, p_pagos jsonb, p_a_barra boolean default true, p_entrega text default 'aca', p_cliente jsonb default null,
  p_descuento numeric default 0, p_descuento_motivo text default null, p_cupon text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_neg uuid := public.mi_negocio(); v_cuenta uuid; v_pedido uuid; v_sub numeric; v_desc numeric; v_total numeric;
  v_caja uuid; v_ticket int; pg jsonb; v_suma numeric := 0; v_medios text[] := '{}'; v_medio text; v_monto numeric;
  v_nombre text; v_tel text; v_dir text; v_cupon text; v_motivo text; v_estado text;
begin
  if v_neg is null then raise exception 'sin_permiso'; end if;
  if coalesce(p_entrega, 'aca') not in ('aca', 'llevar', 'delivery') then raise exception 'entrega_invalida'; end if;

  -- Caja: en los locales que la usan, tiene que estar abierta.
  select id into v_caja from cajas where negocio_id = v_neg and cerrada_at is null;
  if v_caja is null and public.usa_caja(v_neg) then raise exception 'caja_cerrada'; end if;

  -- Datos del cliente
  v_nombre := nullif(left(trim(p_cliente->>'nombre'), 60), '');
  v_tel := nullif(regexp_replace(coalesce(p_cliente->>'telefono', ''), '[^0-9+]', '', 'g'), '');
  v_dir := nullif(left(trim(p_cliente->>'direccion'), 160), '');
  if v_tel is not null and v_tel !~ '^\+?[0-9]{8,15}$' then raise exception 'telefono_invalido'; end if;
  if p_entrega = 'delivery' and (v_nombre is null or v_tel is null or v_dir is null) then raise exception 'faltan_datos_delivery'; end if;
  if p_entrega <> 'delivery' then v_dir := null; end if;

  -- Pagos: 1 o 2 medios distintos
  if jsonb_typeof(p_pagos) <> 'array' or jsonb_array_length(p_pagos) > 2 then raise exception 'pagos_invalidos'; end if;
  for pg in select * from jsonb_array_elements(p_pagos) loop
    v_medio := pg->>'medio';
    v_monto := round((pg->>'monto')::numeric, 2);
    if v_medio not in ('efectivo', 'qr', 'tarjeta', 'transferencia') then raise exception 'medio_invalido'; end if;
    if v_monto is null or v_monto <= 0 then raise exception 'monto_invalido'; end if;
    if v_medio = any(v_medios) then raise exception 'medio_repetido'; end if;
    v_medios := v_medios || v_medio;
    v_suma := v_suma + v_monto;
  end loop;

  -- Número de ticket del día (mismo contador que venta_mostrador)
  perform pg_advisory_xact_lock(hashtext('ticket:' || v_neg::text));
  select coalesce(max(numero_ticket), 0) + 1 into v_ticket from pedidos
    where negocio_id = v_neg and origen = 'mostrador'
      and (creado_at at time zone 'America/Argentina/Buenos_Aires')::date = (now() at time zone 'America/Argentina/Buenos_Aires')::date;

  -- Si lo prepara la barra entra como "nuevo"; si se entrega en el momento queda "entregado";
  -- un delivery que no pasa por la barra queda "listo" para salir.
  v_estado := case when coalesce(p_a_barra, true) then 'nuevo' when p_entrega = 'delivery' then 'listo' else 'entregado' end;

  insert into cuentas (negocio_id, mesa_id) values (v_neg, null) returning id into v_cuenta;
  insert into pedidos (negocio_id, mesa_id, cuenta_id, numero_mesa, numero_ticket, origen, estado, entregado_at, listo_at,
                       entrega, cliente_nombre, cliente_telefono, cliente_direccion)
    values (v_neg, null, v_cuenta, null, v_ticket, 'mostrador', v_estado,
            case when v_estado = 'entregado' then now() end, case when v_estado = 'listo' then now() end,
            coalesce(p_entrega, 'aca'), v_nombre, v_tel, v_dir)
    returning id into v_pedido;
  v_sub := public.cargar_items_pedido(v_neg, v_pedido, p_items);

  -- Descuento y cupón
  v_desc := round(coalesce(p_descuento, 0), 2);
  if v_desc < 0 or v_desc > v_sub then raise exception 'descuento_invalido'; end if;
  if nullif(trim(p_cupon), '') is not null then v_cupon := public.club_canjear_en_venta(v_neg, p_cupon); end if;
  v_motivo := nullif(left(trim(concat_ws(' · ', case when v_cupon is not null then 'Cupón ' || v_cupon end, nullif(trim(p_descuento_motivo), ''))), 80), '');
  v_total := v_sub - v_desc;
  update pedidos set total = v_total, descuento = v_desc, descuento_motivo = case when v_desc > 0 or v_cupon is not null then v_motivo end
    where id = v_pedido;

  -- Lo cobrado tiene que dar justo el total.
  if v_suma <> v_total then raise exception 'pagos_no_suman:%', v_total; end if;
  for pg in select * from jsonb_array_elements(p_pagos) loop
    insert into pagos (negocio_id, cuenta_id, monto, medio, usuario_id, caja_id)
      values (v_neg, v_cuenta, round((pg->>'monto')::numeric, 2), pg->>'medio', auth.uid(), v_caja);
  end loop;
  update cuentas set cerrada_at = now() where id = v_cuenta;

  return jsonb_build_object('pedido', v_pedido, 'ticket', v_ticket, 'subtotal', v_sub, 'descuento', v_desc, 'total', v_total);
end $$;

-- ── Delivery: la barra marca "salió" (queda en "para entregar" hasta que se entrega) ──
create or replace function public.marcar_salio(p_pedido uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update pedidos set salio_at = coalesce(salio_at, now())
   where id = p_pedido and negocio_id = public.mi_negocio() and entrega = 'delivery' and estado = 'listo';
  if not found then raise exception 'pedido_invalido'; end if;
end $$;

-- ── Caja: una venta pagada con dos medios cuenta como una sola venta ──
create or replace function public.resumen_caja(p_caja uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c cajas; v_ventas jsonb; v_ing numeric; v_egr numeric; v_ing_ef numeric; v_egr_ef numeric; v_ven_ef numeric;
begin
  if not public.puede_administrar() then raise exception 'sin_permiso'; end if;
  if p_caja is null then
    select * into c from cajas where negocio_id = public.mi_negocio() and cerrada_at is null;
  else
    select * into c from cajas where id = p_caja and negocio_id = public.mi_negocio();
  end if;
  if not found then return null; end if;

  select coalesce(jsonb_object_agg(medio, total), '{}') into v_ventas
    from (select medio, sum(monto) total from pagos where caja_id = c.id group by medio) x;
  select coalesce(sum(monto) filter (where tipo = 'ingreso'), 0), coalesce(sum(monto) filter (where tipo = 'egreso'), 0),
         coalesce(sum(monto) filter (where tipo = 'ingreso' and medio = 'efectivo'), 0),
         coalesce(sum(monto) filter (where tipo = 'egreso' and medio = 'efectivo'), 0)
    into v_ing, v_egr, v_ing_ef, v_egr_ef
    from movimientos where caja_id = c.id;
  select coalesce(sum(monto), 0) into v_ven_ef from pagos where caja_id = c.id and medio = 'efectivo';

  return jsonb_build_object(
    'id', c.id, 'abierta_at', c.abierta_at, 'cerrada_at', c.cerrada_at,
    'abierta_por', (select nombre from usuarios where id = c.abierta_por),
    'cerrada_por', (select nombre from usuarios where id = c.cerrada_por),
    'monto_inicial', c.monto_inicial,
    'ventas', v_ventas,
    'ventas_total', (select coalesce(sum(monto), 0) from pagos where caja_id = c.id),
    'mesas_cobradas', (select count(distinct cuenta_id) from pagos where caja_id = c.id),
    'ingresos', v_ing, 'egresos', v_egr,
    'efectivo_esperado', coalesce(c.efectivo_esperado, c.monto_inicial + v_ven_ef + v_ing_ef - v_egr_ef),
    'efectivo_contado', c.efectivo_contado,
    'notas', c.notas,
    'movimientos', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'fecha', m.fecha, 'tipo', m.tipo, 'concepto', m.concepto, 'categoria', m.categoria,
        'monto', m.monto, 'medio', m.medio) order by m.fecha desc) from movimientos m where m.caja_id = c.id), '[]')
  );
end $$;

-- ── Permisos ──
revoke execute on function public.abrir_caja_mostrador(numeric) from public, anon;
revoke execute on function public.club_revisar_cupon(text) from public, anon;
revoke execute on function public.cobrar_mostrador(jsonb, jsonb, boolean, text, jsonb, numeric, text, text) from public, anon;
revoke execute on function public.marcar_salio(uuid) from public, anon;
grant execute on function public.abrir_caja_mostrador(numeric) to authenticated;
grant execute on function public.club_revisar_cupon(text) to authenticated;
grant execute on function public.cobrar_mostrador(jsonb, jsonb, boolean, text, jsonb, numeric, text, text) to authenticated;
grant execute on function public.marcar_salio(uuid) to authenticated;
