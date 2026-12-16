-- Módulo 9: reportes más completos (plan Mesa Match PRO).
-- Una sola función que LEE datos: no crea tablas ni columnas ni cambia nada de lo que existe.
-- Para volver atrás: supabase/revertir/20261216000038_reportes_pro.sql
--
-- reporte_pro(desde, hasta) devuelve, para el período:
--   resumen (cobrado, cobros, ticket promedio, pedidos, descuentos, cancelados), descuentos por motivo,
--   ventas por día y por día × hora, por canal, por persona que cobró, por categoría y producto (con ganancia
--   si hay costo cargado), productos que no se vendieron, mesas, reservas y clientes nuevos / que volvieron.
-- La pantalla la llama dos veces (período elegido y el anterior) para comparar.

create or replace function public.reporte_pro(p_desde timestamptz, p_hasta timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_neg uuid := public.mi_negocio();
  v_tz constant text := 'America/Argentina/Buenos_Aires';
  v_clientes jsonb;
begin
  if v_neg is null or not public.puede_administrar() then raise exception 'sin_permiso'; end if;
  if not public.clientes_disponible(v_neg) then raise exception 'plan_sin_reportes'; end if;
  if p_hasta <= p_desde or p_hasta - p_desde > interval '400 days' then raise exception 'periodo_invalido'; end if;

  -- Clientes: misma lista unificada de Panel > Clientes (Club + mostrador + reservas).
  select coalesce(jsonb_agg(c), '[]') into v_clientes
    from jsonb_array_elements(public.clientes_lista()) c
   where (c->>'ultima')::timestamptz >= p_desde and (c->>'ultima')::timestamptz < p_hasta;

  return (
    with pg as (   -- lo cobrado (sin el fiado viejo)
      select pa.monto, pa.medio, pa.usuario_id, pa.cuenta_id, pa.created_at at time zone v_tz as local
        from pagos pa
       where pa.negocio_id = v_neg and pa.medio <> 'fiado' and pa.created_at >= p_desde and pa.created_at < p_hasta
    ), pe as (     -- pedidos del período
      select p.*,
             case when p.origen = 'qr' then 'mesa_qr'
                  when p.origen = 'mozo' then 'mesa_mozo'
                  when p.entrega = 'llevar' then 'llevar'
                  when p.entrega = 'delivery' then 'delivery'
                  else 'mostrador' end as canal
        from pedidos p
       where p.negocio_id = v_neg and p.creado_at >= p_desde and p.creado_at < p_hasta
    ), it as (     -- lo vendido, con categoría y costo actual
      select i.producto_id, i.nombre_producto, i.cantidad, i.cantidad * i.precio_unitario as importe,
             coalesce(c.nombre, 'Sin categoría') as categoria, k.costo
        from items_pedido i
        join pe on pe.id = i.pedido_id and pe.estado <> 'cancelado'
        left join productos pr on pr.id = i.producto_id
        left join categorias c on c.id = pr.categoria_id
        left join producto_costos k on k.producto_id = i.producto_id
    ), cu as (     -- mesas cerradas en el período
      select c.id, m.numero, extract(epoch from (c.cerrada_at - c.abierta_at)) / 60.0 as minutos,
             (select coalesce(sum(pa.monto), 0) from pagos pa where pa.cuenta_id = c.id and pa.medio <> 'fiado') as total
        from cuentas c join mesas m on m.id = c.mesa_id
       where c.negocio_id = v_neg and c.mesa_id is not null and c.cerrada_at is not null
         and c.cerrada_at >= p_desde and c.cerrada_at < p_hasta
         and c.cerrada_at - c.abierta_at between interval '0' and interval '12 hours'
    ), rs as (
      select r.* from reservas r
       where r.negocio_id = v_neg and r.inicio >= p_desde and r.inicio < p_hasta
    )
    select jsonb_build_object(
      'resumen', jsonb_build_object(
        'cobrado', (select coalesce(sum(monto), 0) from pg),
        'cobros', (select count(distinct cuenta_id) from pg),
        'ticket_promedio', (select round(sum(monto) / nullif(count(distinct cuenta_id), 0), 2) from pg),
        'pedidos', (select count(*) from pe where estado <> 'cancelado'),
        'descuentos', (select coalesce(sum(descuento), 0) from pe where estado <> 'cancelado'),
        'con_descuento', (select count(*) from pe where estado <> 'cancelado' and descuento > 0),
        'cancelados', (select count(*) from pe where estado = 'cancelado'),
        'cancelado_importe', (select coalesce(sum(total), 0) from pe where estado = 'cancelado')
      ),
      'por_medio', (select coalesce(jsonb_object_agg(medio, t), '{}') from (select medio, sum(monto) t from pg group by medio) x),
      'descuentos_motivo', (select coalesce(jsonb_agg(x order by x.importe desc), '[]') from (
          select coalesce(nullif(trim(descuento_motivo), ''), 'Sin motivo') as motivo, count(*) as veces, sum(descuento) as importe
            from pe where estado <> 'cancelado' and descuento > 0 group by 1) x),
      'por_dia', (select coalesce(jsonb_agg(x order by x.dia), '[]') from (
          select local::date as dia, sum(monto) as total, count(distinct cuenta_id) as cobros from pg group by 1) x),
      'calor', (select coalesce(jsonb_agg(x), '[]') from (
          select extract(isodow from local)::int as dia, extract(hour from local)::int as hora, sum(monto) as total
            from pg group by 1, 2) x),
      'canales', (select coalesce(jsonb_agg(x order by x.total desc), '[]') from (
          select canal, count(*) as pedidos, sum(total) as total from pe where estado <> 'cancelado' group by canal) x),
      'equipo', (select coalesce(jsonb_agg(x order by x.total desc), '[]') from (
          select coalesce(u.nombre, 'Sin nombre') as nombre, count(distinct pg.cuenta_id) as cobros, sum(pg.monto) as total,
                 (select jsonb_object_agg(medio, t) from (select medio, sum(monto) t from pg p2
                    where p2.usuario_id is not distinct from pg.usuario_id group by medio) m) as por_medio
            from pg left join usuarios u on u.id = pg.usuario_id
           group by pg.usuario_id, u.nombre) x),
      'categorias', (select coalesce(jsonb_agg(x order by x.importe desc), '[]') from (
          select categoria, sum(cantidad) as unidades, sum(importe) as importe,
                 sum(importe - cantidad * costo) filter (where costo is not null) as ganancia,
                 bool_and(costo is not null) as costo_completo
            from it group by categoria) x),
      'productos', (select coalesce(jsonb_agg(x order by x.importe desc), '[]') from (
          select max(nombre_producto) as nombre, max(categoria) as categoria, sum(cantidad) as unidades, sum(importe) as importe,
                 max(costo) as costo,
                 case when bool_and(costo is not null) then sum(importe - cantidad * costo) end as ganancia
            from it group by coalesce(producto_id::text, nombre_producto)) x),
      'sin_vender', (select coalesce(jsonb_agg(x order by x.categoria, x.nombre), '[]') from (
          select pr.nombre, c.nombre as categoria from productos pr join categorias c on c.id = pr.categoria_id
           where pr.negocio_id = v_neg and pr.disponible
             and not exists (select 1 from it where it.producto_id = pr.id)) x),
      'mesas', jsonb_build_object(
        'cuentas', (select count(*) from cu),
        'gasto_promedio', (select round(avg(total), 2) from cu),
        'minutos_promedio', (select round(avg(minutos)::numeric, 0) from cu),
        'por_mesa', (select coalesce(jsonb_agg(x order by x.total desc), '[]') from (
            select numero, count(*) as cuentas, sum(total) as total, round(avg(total), 2) as promedio,
                   round(avg(minutos)::numeric, 0) as minutos
              from cu group by numero) x)
      ),
      'reservas', jsonb_build_object(
        'total', (select count(*) from rs where estado <> 'cancelada'),
        'personas', (select coalesce(sum(personas), 0) from rs where estado <> 'cancelada'),
        'asistio', (select count(*) from rs where estado = 'asistio'),
        'no_vino', (select count(*) from rs where estado = 'no_vino'),
        'canceladas', (select count(*) from rs where estado = 'cancelada')
      ),
      'clientes', jsonb_build_object(
        'activos', jsonb_array_length(v_clientes),
        'nuevos', (select count(*) from jsonb_array_elements(v_clientes) c where (c->>'primera')::timestamptz >= p_desde),
        'volvieron', (select count(*) from jsonb_array_elements(v_clientes) c where (c->>'primera')::timestamptz < p_desde)
      )
    )
  );
end $$;

revoke execute on function public.reporte_pro(timestamptz, timestamptz) from public, anon;
grant execute on function public.reporte_pro(timestamptz, timestamptz) to authenticated;
