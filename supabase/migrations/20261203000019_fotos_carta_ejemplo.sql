-- Fotos para la carta de ejemplo: así el cliente ve cómo queda la carta con fotos desde el primer día.
-- Las fotos están en la app (public/carta-ejemplo/*.webp, de Unsplash, uso libre) y foto_url guarda la ruta "/carta-ejemplo/...".
-- El dueño las puede cambiar o sacar desde "Carta" como cualquier otra foto.

-- Foto de ejemplo de un producto, solo si el nombre es de la carta de ejemplo de ese rubro.
create or replace function public.foto_ejemplo(p_rubro text, p_nombre text) returns text
language sql immutable set search_path = public as $$
  select '/carta-ejemplo/' || (f ->> p_nombre) || '.webp'
  from (select $j${
    "Cucurucho": "cucurucho",
    "Vasito 1/4 kg": "vasito-1-4-kg",
    "Copa helada": "copa-helada",
    "Café": "cafe",
    "Café con leche": "cafe-con-leche",
    "Submarino": "submarino",
    "Licuado": "licuado",
    "Medialunas x2": "medialunas",
    "Croissant": "croissant",
    "Tostado de jamón y queso": "tostado-de-jamon-y-queso",
    "Espresso": "espresso",
    "Cortado": "cortado",
    "Flat white": "flat-white",
    "Latte": "latte",
    "Cappuccino": "cappuccino",
    "Filtrado del día": "filtrado-del-dia",
    "Cold brew": "cold-brew",
    "Iced latte": "iced-latte",
    "Medialuna de manteca": "medialunas",
    "Budín de limón": "budin-de-limon",
    "Cookie con chips": "cookie-con-chips",
    "Provoleta": "provoleta",
    "Empanada de carne": "empanada-de-carne",
    "Ensalada César": "ensalada-cesar",
    "Bife de chorizo": "bife-de-chorizo",
    "Milanesa napolitana": "milanesa-napolitana",
    "Sorrentinos": "sorrentinos",
    "Pollo grillado": "pollo-grillado",
    "Flan casero": "flan-casero",
    "Tiramisú": "tiramisu",
    "Agua sin gas": "agua-sin-gas",
    "Gaseosa": "gaseosa",
    "Copa de vino de la casa": "copa-de-vino-de-la-casa",
    "Gin tonic": "gin-tonic",
    "Fernet con coca": "fernet-con-coca",
    "Negroni": "negroni",
    "Aperol spritz": "aperol-spritz",
    "IPA": "cerveza-ipa",
    "Golden": "cerveza-golden",
    "Stout": "cerveza-stout",
    "Papas con cheddar": "papas-con-cheddar",
    "Tabla de fiambres": "tabla-de-fiambres",
    "Nachos": "nachos",
    "Limonada": "limonada",
    "Pizza muzzarella": "pizza-muzzarella",
    "Pizza napolitana": "pizza-napolitana",
    "Pizza fugazzeta": "pizza-fugazzeta",
    "Pizza mitad y mitad": "pizza-mitad-y-mitad",
    "Empanada de jamón y queso": "empanada-de-jamon-y-queso",
    "Docena de empanadas": "docena-de-empanadas",
    "Gaseosa 1,5 L": "gaseosa",
    "Cerveza 1 L": "cerveza-1-l",
    "Clásica": "hamburguesa-clasica",
    "Doble cheddar": "hamburguesa-doble-cheddar",
    "Veggie": "hamburguesa-veggie",
    "Papas fritas": "papas-fritas",
    "Aros de cebolla": "aros-de-cebolla",
    "Cerveza tirada": "cerveza-tirada",
    "Tostadas francesas": "tostadas-francesas",
    "Avocado toast": "avocado-toast",
    "Huevos benedictinos": "huevos-benedictinos",
    "Bowl de yogur y granola": "bowl-de-yogur-y-granola",
    "Jugo de naranja": "jugo-de-naranja",
    "Pancakes": "pancakes",
    "Porción de torta del día": "porcion-de-torta-del-dia"
  }$j$::jsonb as f) t
  where f ? p_nombre
    and (case when p_rubro = 'heladeria'
           then p_nombre = any (array['Cucurucho', 'Vasito 1/4 kg', 'Copa helada', 'Café', 'Café con leche', 'Submarino',
                                      'Licuado', 'Medialunas x2', 'Croissant', 'Tostado de jamón y queso'])
           else exists (select 1 from jsonb_array_elements(public.carta_ejemplo_json(p_rubro) -> 'cats') c,
                                      jsonb_array_elements(c -> 'p') p where p ->> 'n' = p_nombre)
         end)
$$;
revoke execute on function public.foto_ejemplo(text, text) from public, anon, authenticated;

-- La carta de ejemplo ahora sale con fotos (heladería incluida).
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
  else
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
  end if;

  update productos set foto_url = public.foto_ejemplo(p_rubro, nombre)
  where negocio_id = p_negocio and foto_url is null;
end $$;
revoke execute on function public.cargar_carta_ejemplo(uuid, text) from public, anon, authenticated;
