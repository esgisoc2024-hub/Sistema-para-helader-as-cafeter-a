-- Módulo 2 (productos): carga masiva de la carta desde una planilla y suba de precios en bloque.
-- Solo agrega dos funciones; no cambia tablas. El costo de cada producto ya existe (producto_costos, Premium).
-- Para volver atrás: supabase/revertir/20261211000031_productos_en_bloque.sql

-- Precio redondeado hacia arriba al múltiplo pedido (1, 10, 50, 100...).
create or replace function public.redondear_precio(p numeric, p_multiplo int) returns numeric
language sql immutable as $$
  select case when coalesce(p_multiplo, 1) <= 1 then round(greatest(p, 0), 2)
              else ceil(round(greatest(p, 0), 2) / p_multiplo) * p_multiplo end
$$;

-- ── Carga masiva ──
-- p_filas: [{nombre, categoria, precio, descripcion?, costo?}, ...] (hasta 500).
-- Si el producto ya existe en esa categoría (mismo nombre, sin importar mayúsculas) se actualiza el precio
-- (y la descripción/costo si vienen); si no, se crea. Las categorías que no existen se crean al final de la carta.
-- El costo solo se guarda con plan Premium (igual que en "Precios y márgenes").
create or replace function public.importar_carta(p_filas jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_neg uuid := public.mi_negocio();
  f jsonb; v_cat uuid; v_prod uuid; v_nombre text; v_catnom text; v_precio numeric; v_desc text; v_costo numeric;
  v_creados int := 0; v_actualizados int := 0; v_cats int := 0; v_costos int := 0;
  v_premium boolean := public.puede_administrar();
begin
  if public.mi_rol() is distinct from 'duenio' then raise exception 'sin_permiso'; end if;
  if jsonb_typeof(p_filas) <> 'array' or jsonb_array_length(p_filas) = 0 then raise exception 'importar_vacio'; end if;
  if jsonb_array_length(p_filas) > 500 then raise exception 'importar_demasiadas'; end if;

  for f in select * from jsonb_array_elements(p_filas) loop
    v_nombre := left(btrim(coalesce(f->>'nombre', '')), 80);
    v_catnom := left(btrim(coalesce(f->>'categoria', '')), 60);
    v_desc := nullif(left(btrim(coalesce(f->>'descripcion', '')), 300), '');
    begin
      v_precio := round((f->>'precio')::numeric, 2);
      v_costo := case when nullif(btrim(coalesce(f->>'costo', '')), '') is null then null else round((f->>'costo')::numeric, 2) end;
    exception when others then raise exception 'importar_fila_invalida';
    end;
    if v_nombre = '' or v_catnom = '' or v_precio is null or v_precio < 0 or v_costo < 0 then
      raise exception 'importar_fila_invalida';
    end if;

    select id into v_cat from categorias where negocio_id = v_neg and lower(nombre) = lower(v_catnom) order by orden limit 1;
    if v_cat is null then
      insert into categorias (negocio_id, nombre, orden)
      values (v_neg, v_catnom, coalesce((select max(orden) from categorias where negocio_id = v_neg), 0) + 1)
      returning id into v_cat;
      v_cats := v_cats + 1;
    end if;

    select id into v_prod from productos where negocio_id = v_neg and categoria_id = v_cat and lower(nombre) = lower(v_nombre) limit 1;
    if v_prod is null then
      insert into productos (negocio_id, categoria_id, nombre, descripcion, precio, orden)
      values (v_neg, v_cat, v_nombre, v_desc, v_precio, coalesce((select max(orden) from productos where categoria_id = v_cat), 0) + 1)
      returning id into v_prod;
      v_creados := v_creados + 1;
    else
      update productos set precio = v_precio, descripcion = coalesce(v_desc, descripcion) where id = v_prod;
      v_actualizados := v_actualizados + 1;
    end if;

    if v_costo is not null and v_premium then
      insert into producto_costos (producto_id, negocio_id, costo) values (v_prod, v_neg, v_costo)
      on conflict (producto_id) do update set costo = excluded.costo, updated_at = now();
      v_costos := v_costos + 1;
    end if;
    v_cat := null; v_prod := null;
  end loop;

  return jsonb_build_object('creados', v_creados, 'actualizados', v_actualizados, 'categorias', v_cats, 'costos', v_costos);
end $$;

-- ── Subir (o bajar) precios en bloque ──
-- A una categoría o a toda la carta (p_categoria null), por porcentaje o por monto fijo, redondeando hacia arriba.
-- Cada cambio queda en el historial de precios (trigger existente).
create or replace function public.ajustar_precios(p_categoria uuid, p_modo text, p_valor numeric, p_redondeo int default 1)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_neg uuid := public.mi_negocio(); v_n int;
begin
  if public.mi_rol() is distinct from 'duenio' then raise exception 'sin_permiso'; end if;
  if p_modo not in ('porcentaje', 'monto') or p_valor is null or p_valor = 0
     or (p_modo = 'porcentaje' and (p_valor < -50 or p_valor > 300))
     or coalesce(p_redondeo, 1) not in (1, 10, 50, 100, 500, 1000) then
    raise exception 'ajuste_invalido';
  end if;
  if p_categoria is not null and not exists (select 1 from categorias where id = p_categoria and negocio_id = v_neg) then
    raise exception 'ajuste_invalido';
  end if;
  update productos p
     set precio = public.redondear_precio(
           case when p_modo = 'porcentaje' then p.precio * (1 + p_valor / 100) else p.precio + p_valor end, p_redondeo)
   where p.negocio_id = v_neg and (p_categoria is null or p.categoria_id = p_categoria) and p.precio > 0;
  get diagnostics v_n = row_count;
  return jsonb_build_object('productos', v_n);
end $$;

revoke execute on function public.importar_carta(jsonb) from public, anon;
revoke execute on function public.ajustar_precios(uuid, text, numeric, int) from public, anon;
grant execute on function public.importar_carta(jsonb) to authenticated;
grant execute on function public.ajustar_precios(uuid, text, numeric, int) to authenticated;
grant execute on function public.redondear_precio(numeric, int) to authenticated;
