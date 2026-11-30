-- Rubro del local: el dueño lo elige al crear la cuenta (heladería, cafetería, restaurante, bar, pizzería,
-- panadería, hamburguesería o brunch). Decide la carta de ejemplo y algunos textos del panel.
-- Los locales que ya existían quedan como heladería, que es lo que eran.

alter table public.negocios add column rubro text not null default 'heladeria'
  check (rubro in ('heladeria', 'cafeteria', 'restaurante', 'bar', 'pizzeria', 'panaderia', 'hamburgueseria', 'brunch'));
grant update (rubro) on public.negocios to authenticated;

-- Carta de ejemplo según el rubro. La de heladería es la de siempre (cargar_carta_ejemplo(uuid));
-- las demás salen de una descripción en JSON: listas de opciones y categorías con sus productos.
create or replace function public.carta_ejemplo_json(p_rubro text) returns jsonb
language sql immutable as $$
  select case p_rubro
  when 'cafeteria' then $j${
    "grupos": [
      {"n": "Tamaño", "o": [["Chico", 0], ["Mediano", 600], ["Grande", 1100]]},
      {"n": "Leche", "o": [["Entera", 0], ["Descremada", 0], ["De almendras", 800], ["De avena", 800]]},
      {"n": "Extras", "o": [["Shot extra", 900], ["Jarabe de vainilla", 600], ["Crema", 500]]}
    ],
    "cats": [
      {"n": "Cafés", "p": [
        {"n": "Espresso", "p": 2800},
        {"n": "Cortado", "p": 3200, "g": [["Leche", 1, 1]]},
        {"n": "Flat white", "d": "Doble ristretto con leche texturizada", "p": 4200, "g": [["Leche", 1, 1], ["Extras", 0, 2]]},
        {"n": "Latte", "p": 4000, "g": [["Tamaño", 1, 1], ["Leche", 1, 1], ["Extras", 0, 2]]},
        {"n": "Cappuccino", "p": 4000, "g": [["Tamaño", 1, 1], ["Leche", 1, 1]]},
        {"n": "Filtrado del día", "d": "Preguntá por el origen de hoy", "p": 4500, "g": [["Tamaño", 1, 1]]}
      ]},
      {"n": "Fríos", "p": [
        {"n": "Cold brew", "p": 4600},
        {"n": "Iced latte", "p": 4800, "g": [["Leche", 1, 1], ["Extras", 0, 2]]}
      ]},
      {"n": "Pastelería", "p": [
        {"n": "Medialuna de manteca", "p": 1600},
        {"n": "Croissant", "p": 3200},
        {"n": "Budín de limón", "d": "Porción", "p": 3500},
        {"n": "Cookie con chips", "p": 2900}
      ]}
    ]}$j$::jsonb
  when 'restaurante' then $j${
    "grupos": [
      {"n": "Punto de la carne", "o": [["Jugoso", 0], ["A punto", 0], ["Cocido", 0]]},
      {"n": "Guarnición", "o": [["Papas fritas", 0], ["Puré", 0], ["Ensalada mixta", 0], ["Vegetales grillados", 900]]},
      {"n": "Salsa", "o": [["Fileto", 0], ["Crema", 0], ["Bolognesa", 1200]]}
    ],
    "cats": [
      {"n": "Entradas", "p": [
        {"n": "Provoleta", "p": 7500},
        {"n": "Empanada de carne", "d": "Cortada a cuchillo", "p": 2500},
        {"n": "Ensalada César", "p": 8900}
      ]},
      {"n": "Principales", "p": [
        {"n": "Bife de chorizo", "d": "400 g, con guarnición", "p": 18500, "g": [["Punto de la carne", 1, 1], ["Guarnición", 1, 1]]},
        {"n": "Milanesa napolitana", "d": "Con guarnición", "p": 14500, "g": [["Guarnición", 1, 1]]},
        {"n": "Sorrentinos", "d": "De jamón y queso", "p": 12500, "g": [["Salsa", 1, 1]]},
        {"n": "Pollo grillado", "d": "Con guarnición", "p": 12900, "g": [["Guarnición", 1, 1]]}
      ]},
      {"n": "Postres", "p": [
        {"n": "Flan casero", "d": "Con dulce de leche o crema", "p": 5200},
        {"n": "Tiramisú", "p": 6500}
      ]},
      {"n": "Bebidas", "p": [
        {"n": "Agua sin gas", "p": 2500},
        {"n": "Gaseosa", "p": 3000},
        {"n": "Copa de vino de la casa", "p": 4500}
      ]}
    ]}$j$::jsonb
  when 'bar' then $j${
    "grupos": [
      {"n": "Tamaño", "o": [["Media pinta", 0], ["Pinta", 1500]]},
      {"n": "Gin", "o": [["De la casa", 0], ["Premium", 2500]]},
      {"n": "Salsas", "o": [["Cheddar", 0], ["Barbacoa", 0], ["Alioli", 0]]}
    ],
    "cats": [
      {"n": "Tragos", "p": [
        {"n": "Gin tonic", "p": 7500, "g": [["Gin", 1, 1]]},
        {"n": "Fernet con coca", "p": 6000},
        {"n": "Negroni", "p": 8000},
        {"n": "Aperol spritz", "p": 7500}
      ]},
      {"n": "Cervezas", "p": [
        {"n": "IPA", "p": 4000, "g": [["Tamaño", 1, 1]]},
        {"n": "Golden", "p": 3500, "g": [["Tamaño", 1, 1]]},
        {"n": "Stout", "p": 4000, "g": [["Tamaño", 1, 1]]}
      ]},
      {"n": "Para picar", "p": [
        {"n": "Papas con cheddar", "p": 7500},
        {"n": "Tabla de fiambres", "d": "Para 2", "p": 14000},
        {"n": "Nachos", "p": 8000, "g": [["Salsas", 1, 2]]}
      ]},
      {"n": "Sin alcohol", "p": [
        {"n": "Limonada", "p": 4000},
        {"n": "Gaseosa", "p": 3000}
      ]}
    ]}$j$::jsonb
  when 'pizzeria' then $j${
    "grupos": [
      {"n": "Tamaño", "o": [["Chica (4 porciones)", 0], ["Grande (8 porciones)", 3500]]},
      {"n": "Mitad y mitad", "o": [["Muzzarella", 0], ["Napolitana", 0], ["Fugazzeta", 0], ["Calabresa", 0], ["Jamón y morrones", 0]]},
      {"n": "Extras", "o": [["Doble muzzarella", 2000], ["Huevo", 800], ["Aceitunas", 500]]}
    ],
    "cats": [
      {"n": "Pizzas", "p": [
        {"n": "Pizza muzzarella", "p": 7500, "g": [["Tamaño", 1, 1], ["Extras", 0, 3]]},
        {"n": "Pizza napolitana", "p": 9000, "g": [["Tamaño", 1, 1], ["Extras", 0, 3]]},
        {"n": "Pizza fugazzeta", "p": 9000, "g": [["Tamaño", 1, 1], ["Extras", 0, 3]]},
        {"n": "Pizza mitad y mitad", "d": "Elegí dos gustos", "p": 9500, "g": [["Tamaño", 1, 1], ["Mitad y mitad", 2, 2]]}
      ]},
      {"n": "Empanadas", "p": [
        {"n": "Empanada de carne", "p": 2200},
        {"n": "Empanada de jamón y queso", "p": 2200},
        {"n": "Docena de empanadas", "p": 24000}
      ]},
      {"n": "Bebidas", "p": [
        {"n": "Gaseosa 1,5 L", "p": 4500},
        {"n": "Cerveza 1 L", "p": 6000}
      ]}
    ]}$j$::jsonb
  when 'panaderia' then $j${
    "grupos": [
      {"n": "Tamaño", "o": [["Chico", 0], ["Grande", 900]]},
      {"n": "Leche", "o": [["Entera", 0], ["Descremada", 0], ["De almendras", 800]]}
    ],
    "cats": [
      {"n": "Facturas", "p": [
        {"n": "Medialunas x6", "p": 4800},
        {"n": "Docena de facturas surtidas", "p": 9500},
        {"n": "Vigilante", "p": 1200}
      ]},
      {"n": "Panes", "p": [
        {"n": "Pan francés", "d": "1/2 kg", "p": 2500},
        {"n": "Pan de campo", "p": 4500},
        {"n": "Chipá x12", "p": 4000}
      ]},
      {"n": "Para acompañar", "p": [
        {"n": "Café", "p": 2800, "g": [["Tamaño", 1, 1]]},
        {"n": "Café con leche", "p": 3300, "g": [["Tamaño", 1, 1], ["Leche", 1, 1]]},
        {"n": "Tostado de jamón y queso", "p": 6500}
      ]}
    ]}$j$::jsonb
  when 'hamburgueseria' then $j${
    "grupos": [
      {"n": "Punto de la carne", "o": [["Jugosa", 0], ["A punto", 0], ["Bien cocida", 0]]},
      {"n": "Extras", "o": [["Cheddar extra", 1200], ["Panceta", 1500], ["Huevo frito", 900], ["Cebolla caramelizada", 800]]},
      {"n": "Sin", "o": [["Sin cebolla", 0], ["Sin pepinos", 0], ["Sin tomate", 0], ["Sin salsa", 0]]},
      {"n": "Acompañamiento", "o": [["Papas fritas", 0], ["Papas con cheddar", 2000], ["Aros de cebolla", 1500]]}
    ],
    "cats": [
      {"n": "Hamburguesas", "p": [
        {"n": "Clásica", "d": "Medallón, queso, lechuga y tomate. Con papas", "p": 10500, "g": [["Punto de la carne", 1, 1], ["Acompañamiento", 1, 1], ["Extras", 0, 4], ["Sin", 0, 4]]},
        {"n": "Doble cheddar", "d": "Dos medallones con cheddar y panceta. Con papas", "p": 12500, "g": [["Punto de la carne", 1, 1], ["Acompañamiento", 1, 1], ["Extras", 0, 4], ["Sin", 0, 4]]},
        {"n": "Veggie", "d": "Medallón de lentejas. Con papas", "p": 10000, "g": [["Acompañamiento", 1, 1], ["Extras", 0, 4], ["Sin", 0, 4]]}
      ]},
      {"n": "Para compartir", "p": [
        {"n": "Papas fritas", "p": 5500},
        {"n": "Aros de cebolla", "p": 6000}
      ]},
      {"n": "Bebidas", "p": [
        {"n": "Gaseosa", "p": 3000},
        {"n": "Cerveza tirada", "p": 5000},
        {"n": "Limonada", "p": 4000}
      ]}
    ]}$j$::jsonb
  when 'brunch' then $j${
    "grupos": [
      {"n": "Huevos", "o": [["Revueltos", 0], ["Poché", 0], ["Fritos", 0]]},
      {"n": "Pan", "o": [["De masa madre", 0], ["Integral", 0], ["Sin TACC", 1200]]},
      {"n": "Leche", "o": [["Entera", 0], ["Descremada", 0], ["De avena", 800]]},
      {"n": "Fruta", "o": [["Frutilla", 0], ["Banana", 0], ["Arándanos", 900]]}
    ],
    "cats": [
      {"n": "Brunch", "p": [
        {"n": "Tostadas francesas", "d": "Con frutas y miel", "p": 9500, "g": [["Fruta", 1, 2]]},
        {"n": "Avocado toast", "d": "Con huevo a elección", "p": 10500, "g": [["Pan", 1, 1], ["Huevos", 1, 1]]},
        {"n": "Huevos benedictinos", "p": 11000, "g": [["Pan", 1, 1]]},
        {"n": "Bowl de yogur y granola", "p": 7500, "g": [["Fruta", 1, 2]]}
      ]},
      {"n": "Bebidas", "p": [
        {"n": "Latte", "p": 4000, "g": [["Leche", 1, 1]]},
        {"n": "Jugo de naranja", "p": 4200},
        {"n": "Licuado", "p": 5000, "g": [["Fruta", 1, 1], ["Leche", 1, 1]]}
      ]},
      {"n": "Dulce", "p": [
        {"n": "Pancakes", "d": "Con dulce de leche o maple", "p": 8500},
        {"n": "Porción de torta del día", "p": 6000}
      ]}
    ]}$j$::jsonb
  end
$$;

-- Carga la carta de ejemplo del rubro y 8 mesas.
create or replace function public.cargar_carta_ejemplo(p_negocio uuid, p_rubro text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_carta jsonb := public.carta_ejemplo_json(p_rubro);
  g jsonb; c jsonb; p jsonb; pg jsonb;
  v_grupo uuid; v_cat uuid; v_prod uuid;
  v_grupos jsonb := '{}'::jsonb; -- nombre del grupo → id
  i int; j int; k int;
begin
  if v_carta is null then
    perform public.cargar_carta_ejemplo(p_negocio); -- heladería: la carta de siempre (ya crea las mesas)
    return;
  end if;

  i := 0;
  for g in select * from jsonb_array_elements(v_carta -> 'grupos') loop
    i := i + 1;
    insert into grupos_opciones (negocio_id, nombre, orden) values (p_negocio, g ->> 'n', i) returning id into v_grupo;
    v_grupos := v_grupos || jsonb_build_object(g ->> 'n', v_grupo);
    insert into opciones (negocio_id, grupo_id, nombre, precio_extra, orden)
    select p_negocio, v_grupo, o ->> 0, (o ->> 1)::numeric, n
    from jsonb_array_elements(g -> 'o') with ordinality t(o, n);
  end loop;

  i := 0;
  for c in select * from jsonb_array_elements(v_carta -> 'cats') loop
    i := i + 1;
    insert into categorias (negocio_id, nombre, orden) values (p_negocio, c ->> 'n', i) returning id into v_cat;
    j := 0;
    for p in select * from jsonb_array_elements(c -> 'p') loop
      j := j + 1;
      insert into productos (negocio_id, categoria_id, nombre, descripcion, precio, orden)
      values (p_negocio, v_cat, p ->> 'n', p ->> 'd', (p ->> 'p')::numeric, j) returning id into v_prod;
      k := 0;
      for pg in select * from jsonb_array_elements(coalesce(p -> 'g', '[]'::jsonb)) loop
        k := k + 1;
        insert into producto_grupos (negocio_id, producto_id, grupo_id, minimo, maximo, orden)
        values (p_negocio, v_prod, (v_grupos ->> (pg ->> 0))::uuid, (pg ->> 1)::int, (pg ->> 2)::int, k);
      end loop;
    end loop;
  end loop;

  insert into mesas (negocio_id, numero) select p_negocio, n from generate_series(1, 8) n;
end $$;
revoke execute on function public.cargar_carta_ejemplo(uuid, text) from public, anon, authenticated;
revoke execute on function public.carta_ejemplo_json(text) from public, anon, authenticated;

-- Crear el local con su rubro. Sin rubro (o uno que no existe) queda como heladería.
drop function public.crear_negocio(text, text, boolean, text, text);
create function public.crear_negocio(p_nombre text, p_mi_nombre text, p_con_demo boolean default true,
  p_telefono text default null, p_plan_solicitado text default null, p_rubro text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_neg uuid;
  v_rubro text := case when p_rubro in ('heladeria', 'cafeteria', 'restaurante', 'bar', 'pizzeria', 'panaderia', 'hamburgueseria', 'brunch')
                       then p_rubro else 'heladeria' end;
begin
  if auth.uid() is null then raise exception 'no_autenticado'; end if;
  if exists (select 1 from usuarios where id = auth.uid()) then raise exception 'ya_tiene_negocio'; end if;
  insert into negocios (nombre, telefono, plan_solicitado, rubro)
  values (trim(p_nombre), nullif(trim(p_telefono), ''),
          case when p_plan_solicitado in ('basico', 'premium') then p_plan_solicitado end, v_rubro)
  returning id into v_neg;
  insert into usuarios (id, negocio_id, nombre, rol) values (auth.uid(), v_neg, trim(p_mi_nombre), 'duenio');
  if p_con_demo then perform public.cargar_carta_ejemplo(v_neg, v_rubro); end if;
  return v_neg;
end $$;
revoke execute on function public.crear_negocio(text, text, boolean, text, text, text) from public, anon;
grant execute on function public.crear_negocio(text, text, boolean, text, text, text) to authenticated;

-- "Mis locales" muestra el rubro de cada local.
create or replace function public.admin_locales() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'sin_permiso'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', n.id, 'nombre', n.nombre, 'rubro', n.rubro, 'estado', n.estado, 'plan', n.plan, 'plan_solicitado', n.plan_solicitado, 'telefono', n.telefono, 'alta', n.created_at, 'logo_url', n.logo_url,
      'situacion', public.situacion_local(n.id), 'prueba_hasta', n.prueba_hasta,
      'mp_estado', n.mp_estado, 'mp_plan', n.mp_plan,
      'duenio', d.nombre, 'email', d.email,
      'equipo', (select count(*) from usuarios u where u.negocio_id = n.id),
      'mesas', (select count(*) from mesas m where m.negocio_id = n.id and m.activa),
      'productos', (select count(*) from productos p where p.negocio_id = n.id),
      'pedidos_7d', (select count(*) from pedidos p where p.negocio_id = n.id and p.estado <> 'cancelado' and p.creado_at > now() - interval '7 days'),
      'pedidos_30d', (select count(*) from pedidos p where p.negocio_id = n.id and p.estado <> 'cancelado' and p.creado_at > now() - interval '30 days'),
      'ventas_30d', (select coalesce(sum(monto), 0) from pagos g where g.negocio_id = n.id and g.created_at > now() - interval '30 days'),
      'ultimo_pedido', (select max(creado_at) from pedidos p where p.negocio_id = n.id),
      'contacto', s.contacto, 'pagado_hasta', s.pagado_hasta, 'notas', s.notas
    ) order by n.created_at desc)
    from negocios n
    left join admin_seguimiento s on s.negocio_id = n.id
    left join lateral (
      select u.nombre, au.email from usuarios u join auth.users au on au.id = u.id
      where u.negocio_id = n.id and u.rol = 'duenio' order by u.created_at limit 1
    ) d on true
  ), '[]'::jsonb);
end $$;
