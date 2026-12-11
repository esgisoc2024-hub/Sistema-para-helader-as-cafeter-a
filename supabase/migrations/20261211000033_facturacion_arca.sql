-- Módulo 4: factura electrónica con ARCA, conexión directa (WSAA + WSFEv1), sin intermediarios (decisión de gi 11/12).
-- Cada local carga sus datos fiscales y su certificado de ARCA. La clave privada se genera en el servidor y queda cifrada en Vault:
-- nunca pasa por el navegador. Las facturas solo las crea la función "arca" (service_role), nunca el navegador.
-- Solo agrega tablas y funciones nuevas. Para volver atrás: supabase/revertir/20261211000033_facturacion_arca.sql

-- ¿El local puede facturar? Todos los planes, mientras la cuenta no esté vencida ni suspendida.
create or replace function public.facturacion_disponible(p_negocio uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.situacion_local(p_negocio) not in ('vencida', 'suspendido'), false)
$$;
revoke execute on function public.facturacion_disponible(uuid) from public, anon;
grant execute on function public.facturacion_disponible(uuid) to authenticated;

-- ───────── Datos fiscales de cada local ─────────
create table public.fiscal_config (
  negocio_id uuid primary key references public.negocios (id) on delete cascade,
  cuit text not null check (cuit ~ '^\d{11}$'),
  razon_social text not null check (length(razon_social) between 2 and 120),
  condicion text not null check (condicion in ('monotributo', 'responsable_inscripto')),
  punto_venta int not null check (punto_venta between 1 and 99998),
  domicilio text check (domicilio is null or length(domicilio) <= 200),
  iibb text check (iibb is null or length(iibb) <= 30),
  inicio_actividades date,
  -- 'prueba' = homologación de ARCA (no son facturas reales). 'produccion' = facturas reales.
  ambiente text not null default 'prueba' check (ambiente in ('prueba', 'produccion')),
  csr text,                 -- pedido de certificado (público, se sube a ARCA)
  certificado text,         -- certificado que devuelve ARCA (público)
  certificado_vence timestamptz,
  clave_id uuid,            -- clave privada en Vault (solo la lee la función del servidor)
  conectado_at timestamptz, -- última prueba de conexión correcta
  actualizado_at timestamptz not null default now()
);
alter table public.fiscal_config enable row level security;
-- El dueño ve sus datos. Nadie escribe directo: se usa guardar_datos_fiscales() o la función "arca".
create policy fiscal_config_ver on public.fiscal_config for select to authenticated
  using (negocio_id = public.mi_negocio() and public.mi_rol() = 'duenio');

-- Al borrar los datos fiscales (o el local) se borra la clave del Vault.
create or replace function public.tg_fiscal_borrar_clave() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.clave_id is not null then delete from vault.secrets where id = old.clave_id; end if;
  return old;
end $$;
revoke execute on function public.tg_fiscal_borrar_clave() from public, anon, authenticated;
create trigger fiscal_borrar_clave after delete on public.fiscal_config
  for each row execute function public.tg_fiscal_borrar_clave();

create or replace function public.guardar_datos_fiscales(
  p_cuit text, p_razon_social text, p_condicion text, p_punto_venta int,
  p_domicilio text default null, p_iibb text default null, p_inicio date default null, p_ambiente text default 'prueba')
returns void language plpgsql security definer set search_path = public as $$
declare v_neg uuid := public.mi_negocio(); v_cuit text := regexp_replace(coalesce(p_cuit, ''), '\D', '', 'g');
        v_ant fiscal_config;
begin
  if v_neg is null or public.mi_rol() is distinct from 'duenio' then raise exception 'sin_permiso'; end if;
  if not public.facturacion_disponible(v_neg) then raise exception 'sin_facturacion'; end if;
  if not public.cuit_valido(v_cuit) then raise exception 'cuit_invalido'; end if;
  if coalesce(p_ambiente, 'prueba') not in ('prueba', 'produccion') then raise exception 'ambiente_invalido'; end if;
  select * into v_ant from fiscal_config where negocio_id = v_neg;
  insert into fiscal_config (negocio_id, cuit, razon_social, condicion, punto_venta, domicilio, iibb, inicio_actividades, ambiente)
  values (v_neg, v_cuit, trim(p_razon_social), p_condicion, p_punto_venta, nullif(trim(p_domicilio), ''), nullif(trim(p_iibb), ''), p_inicio, coalesce(p_ambiente, 'prueba'))
  on conflict (negocio_id) do update set cuit = excluded.cuit, razon_social = excluded.razon_social, condicion = excluded.condicion,
    punto_venta = excluded.punto_venta, domicilio = excluded.domicilio, iibb = excluded.iibb,
    inicio_actividades = excluded.inicio_actividades, ambiente = excluded.ambiente, actualizado_at = now();
  -- Si cambió el CUIT o el ambiente, el certificado viejo ya no sirve: hay que pedir uno nuevo.
  if v_ant.negocio_id is not null and (v_ant.cuit <> v_cuit or v_ant.ambiente <> coalesce(p_ambiente, 'prueba')) then
    update fiscal_config set csr = null, certificado = null, certificado_vence = null, conectado_at = null where negocio_id = v_neg;
    if v_ant.clave_id is not null then
      delete from vault.secrets where id = v_ant.clave_id;
      update fiscal_config set clave_id = null where negocio_id = v_neg;
    end if;
    delete from arca_tokens where negocio_id = v_neg;
  end if;
end $$;

-- Dígito verificador del CUIT.
create or replace function public.cuit_valido(p text) returns boolean
language plpgsql immutable set search_path = public as $$
declare pesos int[] := array[5,4,3,2,7,6,5,4,3,2]; s int := 0; dv int;
begin
  if p is null or p !~ '^\d{11}$' then return false; end if;
  for i in 1..10 loop s := s + substr(p, i, 1)::int * pesos[i]; end loop;
  dv := 11 - (s % 11);
  if dv = 11 then dv := 0; elsif dv = 10 then dv := 9; end if;
  return dv = substr(p, 11, 1)::int;
end $$;
grant execute on function public.cuit_valido(text) to authenticated;

-- ───────── Credenciales de ARCA (solo servidor) ─────────
-- Ticket de acceso de WSAA: dura 12 h y ARCA no da otro mientras esté vigente, así que se guarda.
create table public.arca_tokens (
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  ambiente text not null check (ambiente in ('prueba', 'produccion')),
  token text not null,
  sign text not null,
  vence timestamptz not null,
  primary key (negocio_id, ambiente)
);
alter table public.arca_tokens enable row level security; -- sin políticas: solo service_role

create or replace function public.arca_guardar_clave(p_negocio uuid, p_clave text, p_csr text) returns void
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select clave_id into v_id from fiscal_config where negocio_id = p_negocio;
  if not found then raise exception 'faltan_datos_fiscales'; end if;
  if v_id is not null then delete from vault.secrets where id = v_id; end if;
  v_id := vault.create_secret(p_clave, 'arca:' || p_negocio || ':' || gen_random_uuid(), 'Clave privada ARCA');
  update fiscal_config set clave_id = v_id, csr = p_csr, certificado = null, certificado_vence = null, conectado_at = null, actualizado_at = now()
   where negocio_id = p_negocio;
  delete from arca_tokens where negocio_id = p_negocio;
end $$;

create or replace function public.arca_clave(p_negocio uuid) returns text
language sql stable security definer set search_path = public as $$
  select d.decrypted_secret from fiscal_config f join vault.decrypted_secrets d on d.id = f.clave_id where f.negocio_id = p_negocio
$$;
revoke execute on function public.arca_guardar_clave(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.arca_clave(uuid) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.arca_guardar_clave(uuid, text, text) to service_role;
    grant execute on function public.arca_clave(uuid) to service_role;
  end if;
end $$;

-- ───────── Facturas emitidas ─────────
create table public.facturas (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  cuenta_id uuid references public.cuentas (id) on delete set null,
  ambiente text not null check (ambiente in ('prueba', 'produccion')),
  -- Códigos de ARCA: 1 Factura A, 6 Factura B, 11 Factura C; 3, 8, 13 = notas de crédito A, B, C.
  tipo int not null check (tipo in (1, 6, 11, 3, 8, 13)),
  punto_venta int not null,
  numero bigint not null,
  fecha date not null,
  total numeric(14, 2) not null check (total > 0),
  neto numeric(14, 2) not null,
  iva numeric(14, 2) not null default 0,
  doc_tipo int not null,            -- 80 CUIT, 96 DNI, 99 consumidor final sin identificar
  doc_nro text not null default '0',
  receptor_nombre text,
  receptor_condicion int not null,  -- condición IVA del receptor (RG 5616): 1 RI, 5 consumidor final, 6 monotributo…
  cae text not null,
  cae_vence date not null,
  asociada_id uuid references public.facturas (id) on delete set null, -- la factura que anula una nota de crédito
  usuario_id uuid references public.usuarios (id) on delete set null,
  creado_at timestamptz not null default now(),
  unique (negocio_id, ambiente, punto_venta, tipo, numero)
);
create index facturas_negocio_fecha on public.facturas (negocio_id, creado_at desc);
create index facturas_cuenta on public.facturas (cuenta_id);
create unique index facturas_una_nc_por_factura on public.facturas (asociada_id) where asociada_id is not null;
alter table public.facturas enable row level security;
-- El dueño y el equipo ven las facturas de su local (para reimprimir). Nadie las crea ni cambia desde el navegador.
create policy facturas_ver on public.facturas for select to authenticated using (negocio_id = public.mi_negocio());

-- Total cobrado de una cuenta (mesa o venta de mostrador), para que la función de ARCA no confíe en el navegador.
create or replace function public.arca_total_cuenta(p_cuenta uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('negocio_id', c.negocio_id, 'total', coalesce((select sum(monto) from pagos p where p.cuenta_id = c.id and p.medio <> 'fiado'), 0),
    'cerrada', c.cerrada_at is not null)
  from cuentas c where c.id = p_cuenta
$$;
revoke execute on function public.arca_total_cuenta(uuid) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.arca_total_cuenta(uuid) to service_role;
    grant execute on function public.facturacion_disponible(uuid) to service_role;
    grant select, insert, update, delete on public.arca_tokens to service_role;
    grant select, insert on public.facturas to service_role;
    grant select, update on public.fiscal_config to service_role;
  end if;
end $$;

-- Datos que se imprimen en la factura (nada secreto) y si ya está conectado con ARCA. Para todo el equipo del local.
create or replace function public.datos_fiscales() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('cuit', f.cuit, 'razon_social', f.razon_social, 'condicion', f.condicion, 'punto_venta', f.punto_venta,
    'domicilio', f.domicilio, 'iibb', f.iibb, 'inicio_actividades', f.inicio_actividades, 'ambiente', f.ambiente,
    'listo', f.certificado is not null and public.facturacion_disponible(f.negocio_id))
  from fiscal_config f where f.negocio_id = public.mi_negocio()
$$;
revoke execute on function public.datos_fiscales() from public, anon;
grant execute on function public.datos_fiscales() to authenticated;

revoke execute on function public.guardar_datos_fiscales(text, text, text, int, text, text, date, text) from public, anon;
grant execute on function public.guardar_datos_fiscales(text, text, text, int, text, text, date, text) to authenticated;
