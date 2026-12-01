-- Textos de los correos de Mesa Match, editables desde /admin → Correos (solo administradoras).
-- Los usan las funciones "avisos" (avisos de prueba y pagos) y "correo-auth" (confirmar cuenta y recuperar contraseña,
-- enganchada al envío de correos de Supabase). Formato: {variable}, **negrita** y una línea en blanco entre párrafos.

create table public.plantillas_correo (
  clave text primary key,
  asunto text not null check (length(trim(asunto)) between 1 and 200),
  titulo text not null check (length(titulo) <= 200),
  cuerpo text not null check (length(cuerpo) <= 5000),
  boton text not null default '' check (length(boton) <= 60),
  actualizado_at timestamptz not null default now()
);

alter table public.plantillas_correo enable row level security;
create policy plantillas_admin_ver on public.plantillas_correo for select to authenticated using (public.es_admin());
create policy plantillas_admin_editar on public.plantillas_correo for update to authenticated
  using (public.es_admin()) with check (public.es_admin());

insert into public.plantillas_correo (clave, asunto, titulo, cuerpo, boton) values
  ('confirmar_cuenta', 'Confirmá tu cuenta de Mesa Match', '¡Bienvenido a Mesa Match, {nombre}!', 'Gracias por crear tu local. Tocá el botón para confirmar tu email y empezar tu prueba gratis.

Si no creaste una cuenta en Mesa Match, ignorá este correo.', 'Confirmar mi cuenta'),
  ('recuperar_contrasena', 'Elegí una contraseña nueva para Mesa Match', 'Contraseña nueva', 'Pediste cambiar la contraseña de tu cuenta de Mesa Match. Tocá el botón para elegir una nueva.

Si no lo pediste vos, ignorá este correo: tu contraseña sigue igual.', 'Elegir contraseña nueva'),
  ('prueba_por_terminar', 'Tu prueba de Mesa Match termina el {fecha}', 'Hola {duenio}, tu prueba está por terminar', 'La prueba gratis de **{negocio}** termina el **{fecha}**.

Para seguir usando la carta QR, la barra y todo lo que ya cargaste, elegí tu plan: {planes}. Se paga con Mercado Pago, mes a mes y sin permanencia.', 'Elegir mi plan'),
  ('prueba_terminada', 'Terminó tu prueba de Mesa Match', 'Terminó tu prueba gratis', 'La prueba de **{negocio}** terminó el {fecha}. Tu carta QR sigue andando hasta el **{fecha_pausa}**; después se pausa hasta que elijas un plan.

Planes: {planes}. No perdés nada de lo que cargaste.', 'Elegir mi plan'),
  ('admin_prueba_terminada', 'Terminó la prueba de {negocio}', 'Terminó la prueba de {negocio}', 'Dueño: {duenio}, {email}{whatsapp}

Pidió el plan {plan} al registrarse. La carta se pausa el {fecha_pausa} si no se suscribe.', 'Ver en Mis locales'),
  ('admin_pago_recibido', 'Pago recibido: {negocio} ({plan})', '{negocio} pagó su plan {plan}', 'Mercado Pago aprobó el cobro. Queda activo hasta el {fecha}.

Dueño: {duenio}, {email}{whatsapp}', 'Ver en Mis locales'),
  ('admin_baja', '{negocio} canceló o pausó su suscripción', '{negocio} dio de baja su suscripción', 'Mercado Pago informa la suscripción como “{estado_mp}”. Sigue activo hasta {hasta} y después entra en los días de gracia.

Dueño: {duenio}, {email}{whatsapp}', 'Ver en Mis locales')
on conflict (clave) do nothing;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select on public.plantillas_correo to service_role;
  end if;
end $$;
