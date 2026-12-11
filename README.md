# Mesa Match — sistema para heladerías-cafetería

Pedidos en mesa por QR, comandas en la barra en tiempo real, mapa de mesas con cobro y reportes de ventas y espera.
Resuelve los dolores relevados en reseñas: demora en mesa, faltantes que siguen en la carta, errores al cobrar y decisiones sin datos.

## Qué incluye (versión 1)

| Pantalla | Ruta | Rol |
|---|---|---|
| Carta por QR + carrito + opciones (sabores, leche, tamaño, extras) | `/m/<codigo-de-mesa>` | Cliente (sin cuenta) |
| Estado del pedido, llamar al mozo, pedir la cuenta | misma pantalla, pestaña “Mi pedido” | Cliente |
| Mostrador / para llevar: armar la venta, cobrar (con vuelto) y número de ticket del día | `/panel/mostrador` | Barra, mozo, dueño |
| Comandas de barra (tiempo real, aviso sonoro, alerta a los 10 min) + “sin stock” | `/panel/barra` | Barra, mozo, dueño |
| Mapa de mesas, detalle, cargar pedido a mano, cobrar y cerrar | `/panel/mesas` | Mozo, dueño |
| Carta: categorías, productos, precios y listas de opciones por producto | `/panel/carta` | Dueño |
| Apariencia (nombre, portada con foto o video, logo, color), mesas, QR para imprimir y equipo | `/panel/local` | Dueño |
| Reportes: cobrado, pedidos, espera promedio y máxima, ranking de productos y de cada lista de opciones | `/panel/reportes` | Dueño |

**Plan Premium → Administración** (`/panel/administracion`, solo el dueño de un local Premium): caja con apertura, movimientos y cierre con diferencia; libro diario por día; cuentas por pagar con gastos fijos mensuales y pagos parciales; proveedores con artículos, costos, plazo de pago y deuda; cuentas por cobrar con clientes, deudas, cobros y "Fiado" al cerrar una mesa; empleados con comisión configurable y liquidación mensual que pasa a cuentas por pagar; precios, costos y márgenes con historial de precios; resultado del mes comparado con el anterior. Diseño completo y próximas etapas en `docs/superpowers/specs/2026-11-17-modulo-administrativo-design.md`.

**Equipo**: el dueño crea las cuentas de sus empleados desde Local y QR → Equipo (nombre, usuario, contraseña y acceso: Mozo/cajero o Barra/cocina), sin email. Las crea la función de Supabase `supabase/functions/equipo` (desplegar con `supabase functions deploy equipo`). El empleado entra en Ingresar → pestaña Equipo con el código del local, su usuario y su contraseña.

**Panel de la plataforma** (`/admin`, solo cuentas en la tabla `administradores`): lista de todos los locales con su actividad, estado (prueba, activo, suspendido), pago y notas privadas. Un local suspendido deja de recibir pedidos por QR.

Fuera de la v1: facturación electrónica ARCA, cobro online en el QR, stock de insumos por receta, delivery y reservas.

## Cómo funciona

- **Next.js 15** (App Router) + **Tailwind 4**, todo en el navegador; se publica en **Vercel**.
- **Supabase**: Postgres con RLS por negocio, Auth para el personal y Realtime para la barra y las mesas.
- El cliente no tiene cuenta: solo usa funciones SQL acotadas (`carta_mesa`, `crear_pedido`, `estado_mesa`, `llamar_desde_mesa`) que validan precio, stock y sabores en el servidor. El precio se copia a cada ítem al pedir.
- **Opciones por producto**: el dueño arma listas reutilizables (Sabores, Leche, Tamaño, Extras) con precio extra opcional, y en cada producto marca cuáles usa, si son obligatorias y cuántas se eligen. Marcar una opción "sin stock" la saca de todos los productos; si un producto se queda sin opciones obligatorias, se oculta solo.
- Una **cuenta** es la visita de un grupo a una mesa: se abre con el primer pedido y se cierra al cobrar, así la mesa siguiente arranca de cero.
- Una **venta de mostrador** (`venta_mostrador`) crea el pedido y lo cobra en un solo paso: la cuenta no tiene mesa y se cierra en el momento, el pago entra a la caja abierta y a los reportes, y el pedido lleva un número de ticket que se reinicia cada día. Si “Lo prepara la barra” está activo, aparece en las comandas como “Mostrador · N° 12”; si no, queda como entregado.
- El dueño crea el negocio (opcionalmente con carta de ejemplo y 8 mesas) y comparte un **código de equipo**; quien se une entra como mozo y el dueño le cambia el rol.
- **Rubro del local**: al crear la cuenta el dueño elige heladería, cafetería, restaurante, bar, pizzería, hamburguesería o brunch (`/registro?rubro=pizzeria` lo deja elegido). El rubro carga su propia carta de ejemplo (`cargar_carta_ejemplo(negocio, rubro)`) y adapta textos del panel: la pantalla de comandas se llama "Cocina" en restaurante, pizzería, hamburguesería y brunch. Se cambia en Local y QR → Apariencia. Los locales anteriores quedan como heladería.

## Puesta en marcha

1. Crear un proyecto en Supabase y correr, en orden, los archivos de `supabase/migrations/`
   (SQL Editor, o `supabase db push` con la CLI). El último crea el almacenamiento de imágenes.
2. En Supabase → Authentication, para probar rápido se puede desactivar “Confirm email”.
3. La URL y la publishable key del proyecto actual ya están en `src/lib/supabase.ts` (son públicas). Para usar otro proyecto, copiar `.env.example` a `.env.local`.
4. `npm install` y `npm run dev` → http://localhost:3000
5. Crear cuenta → “Soy el dueño” → imprimir los QR desde **Local y QR**.

Para Vercel: importar el repo (las variables son opcionales). En Supabase → Authentication → URL Configuration, poner el link de Vercel en Site URL.

## Pruebas de la base de datos

`supabase/tests/flujo.sql` recorre el flujo completo (alta, pedido por QR, barra, sin stock, cobro, reporte, aislamiento entre negocios y permisos de roles) sobre un Postgres común:

```bash
createdb prueba && psql -d prueba -f supabase/tests/stub_supabase.sql \
  -f supabase/migrations/20261116000000_esquema_inicial.sql -f supabase/tests/flujo.sql
```

Termina con `TODO OK`. La venta por mostrador tiene su propia prueba, que corre sobre todas las migraciones:

```bash
createdb mostrador && psql -d mostrador -f supabase/tests/stub_supabase.sql \
  $(for f in supabase/migrations/*.sql; do echo -f $f; done) -f supabase/tests/mostrador.sql
```

Termina con `MOSTRADOR OK` (los errores de `storage` son esperables: el stub no simula el almacenamiento de imágenes).

El mostrador completo (dos medios de pago y transferencia, descuento y cupón del Club, para llevar y delivery, caja abierta en Premium) se prueba igual con `supabase/tests/mostrador_completo.sql` y termina con `MOSTRADOR COMPLETO OK`. Si hay que volver atrás su migración, está `supabase/revertir/20261211000029_mostrador_completo.sql`.

La prueba gratis, la gracia y la suscripción con Mercado Pago tienen su propia prueba (termina con `SUSCRIPCION OK`):

```bash
createdb suscripcion && psql -d suscripcion -f supabase/tests/stub_supabase.sql \
  $(for f in supabase/migrations/*.sql; do echo -f $f; done) -f supabase/tests/suscripcion.sql
```

Los rubros (carta de ejemplo de cada uno, valor por defecto y pedido desde el QR) tienen su prueba (termina con `RUBROS OK`):

```bash
createdb rubros && psql -d rubros -f supabase/tests/stub_supabase.sql \
  $(for f in supabase/migrations/*.sql; do echo -f $f; done) -f supabase/tests/rubros.sql
```

`supabase/tests/integraciones.sql` prueba que solo el dueño carga las credenciales de Rappi/PedidosYa/Mercado Pago/Nave y que la clave secreta se guarda cifrada (Supabase Vault) y nunca se lee desde el navegador:

```bash
createdb integraciones && psql -d integraciones -f supabase/tests/stub_supabase.sql \
  $(for f in supabase/migrations/*.sql; do echo -f $f; done) -f supabase/tests/integraciones.sql
```

Los límites contra abuso (tope de intentos al código del equipo, código de 10 caracteres para locales nuevos y llamado al mozo desde el QR) tienen su prueba (termina con `LIMITES OK`):

```bash
createdb limites && psql -d limites -f supabase/tests/stub_supabase.sql \
  $(for f in supabase/migrations/*.sql; do echo -f $f; done) -f supabase/tests/limites.sql
```

Reservas (agenda del local, mesa reservada, página pública y aislamiento entre locales; termina con `reservas: todo OK`), y la prueba de dos personas asignando la misma mesa a la vez:

```bash
createdb reservas && psql -d reservas -f supabase/tests/stub_supabase.sql \
  $(for f in supabase/migrations/*.sql; do echo -f $f; done) -f supabase/tests/reservas.sql
createdb simultaneas && psql -d simultaneas -f supabase/tests/stub_supabase.sql \
  $(for f in supabase/migrations/*.sql; do echo -f $f; done) && DB=simultaneas bash supabase/tests/reservas_simultaneas.sh
```

## Reservas (Premium)

- **Página pública** `mesamatch.com/reservar/<dirección-del-local>` (la misma dirección que usan los subdominios). El cliente elige personas, día y hora y pone su nombre; al final se abre el **WhatsApp del local** con el mensaje armado. Esa reserva no se guarda sola: el local confirma por WhatsApp.
- `?embed=1` muestra la página para meterla en el sitio del local con un iframe (el código está en Reservas → Ajustes).
- **Panel → Reservas**: agenda por día con personas por horario, filtros por estado (confirmada, asistió, no vino, cancelada), mesa opcional y carga manual. El dueño configura días, horarios, personas y anticipación en Ajustes.
- La mesa asignada aparece **“Reservada 21:00”** en el plano y la lista desde 30 minutos antes. No cambia el estado de la mesa ni los pedidos.
- Preparado para después (sin uso): seña, recordatorio del día anterior, referencia externa (Fudo) y estado `pendiente` para reservas web.


## Prueba gratis y suscripción

- Cada local nuevo tiene **14 días de prueba gratis** (prueba el plan que eligió al registrarse) y después **2 días de gracia**. Pasada la gracia, la carta QR se pausa y el dueño solo ve la pantalla **Mi plan** (`/panel/suscripcion`).
- El dueño se suscribe con **Mercado Pago** (débito mensual). Cuando Mercado Pago confirma el pago, el local pasa solo a *Activo* con su plan y queda pagado hasta el próximo cobro. Si un cobro falla o da de baja, al llegar esa fecha entra en gracia y después se pausa.
- En **Mis locales** (`/admin`) se cambian los días de prueba y de gracia, los precios y el email de avisos; se ve cuántos días le quedan a cada local y se puede extender una prueba.
- Avisos por email (Resend): al cliente 3 días antes y el día que vence la prueba; a la administradora cuando vence una prueba, cuando entra un pago y cuando alguien da de baja.

### Puesta en marcha

1. Aplicar la migración `20261126000015_prueba_y_suscripcion.sql`.
2. Publicar las funciones: `supabase functions deploy suscripcion mercadopago avisos` (`mercadopago` y `avisos` van sin verificación de JWT, ver `supabase/config.toml`).
3. Secretos de las funciones (Supabase → Edge Functions → Secrets):
   - `MP_ACCESS_TOKEN`: Access Token de producción de la aplicación de Mercado Pago.
   - `MP_WEBHOOK_SECRET`: clave secreta de los webhooks de esa aplicación (opcional pero recomendado).
   - `APP_URL`: dirección pública del sistema, por ejemplo `https://mesamatch.vercel.app`.
   - `RESEND_API_KEY` y `AVISOS_REMITENTE` (por ejemplo `Mesa Match <avisos@tudominio.com>`): cuando haya dominio verificado en Resend. Hasta entonces los avisos quedan guardados y no se manda nada.
4. En Mercado Pago → Tus integraciones → Webhooks: URL `https://<proyecto>.supabase.co/functions/v1/mercadopago`, eventos **Planes y suscripciones** (`subscription_preapproval` y `subscription_authorized_payment`).
5. Cron diario de avisos (SQL, con las extensiones `pg_cron` y `pg_net`):

```sql
create extension if not exists pg_cron; create extension if not exists pg_net;
select vault.create_secret(encode(gen_random_bytes(24), 'hex'), 'avisos_secreto');
select cron.schedule('avisos-diarios', '0 12 * * *', $$
  select net.http_post(
    url := 'https://<proyecto>.supabase.co/functions/v1/avisos',
    headers := jsonb_build_object('x-avisos-secreto', (select decrypted_secret from vault.decrypted_secrets where name = 'avisos_secreto'))
  ) $$);
```

## Club del local (plan Premium)

- Desde **Clientes → Club del local** (`/panel/club`) el dueño arma su club: tarjeta de sellos (cuántos y qué premio), la promo para los que no vuelven (oferta, código, vencimiento y mensaje) y valida en caja los cupones (`VOLVE15`) y los premios (`PREMIO-…`). Todo con el color del local.
- Mientras no guarda nada, el club usa un **ejemplo según el rubro** (por ejemplo, en una cafetería: "Un café con medialuna gratis" y "2x1 en cafés de lunes a jueves") y ya aparece en la carta QR.
- El cliente se suma desde la carta QR (nombre, WhatsApp y/o email, y si acepta recibir promos) y suma **un sello por día** cuando pide desde la mesa. Su tarjeta queda en `/club/<token>`; con `?baja=1` deja de recibir promos.
- La promo sale por **WhatsApp** (botón por socio que abre el chat con el mensaje escrito) o por **email** (función `club`, con el nombre y el color del local). Opcional: email automático a quien cumple los días sin venir.

### Puesta en marcha

1. Aplicar la migración `20261208000026_club_del_local.sql`.
2. Publicar la función: `supabase functions deploy club` (va sin verificación de JWT: la función revisa la sesión del dueño o la clave del cron). Usa los mismos secretos que `avisos` (`RESEND_API_KEY`, `AVISOS_REMITENTE`, `APP_URL`).
3. Cron diario de los emails automáticos (usa la misma clave `avisos_secreto`):

```sql
select cron.schedule('club-diario', '0 14 * * *', $$
  select net.http_post(
    url := 'https://<proyecto>.supabase.co/functions/v1/club',
    headers := jsonb_build_object('x-avisos-secreto', (select decrypted_secret from vault.decrypted_secrets where name = 'avisos_secreto'))
  ) $$);
```

Prueba de la base (termina con `CLUB OK`):

```bash
createdb club && psql -d club -f supabase/tests/stub_supabase.sql \
  $(for f in supabase/migrations/*.sql; do echo -f $f; done) -f supabase/tests/club.sql
```
