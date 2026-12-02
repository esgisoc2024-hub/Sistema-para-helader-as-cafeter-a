# Ecosistema digital de Mesa Match

**Objetivo:** que dueños de restaurantes, heladerías, cafeterías, bodegones, pizzerías y bares conozcan Mesa Match,
entren a **mesamatch.com** y creen su **cuenta de prueba gratis**. Para los que todavía no se deciden, el segundo paso
es el Instagram **[@emuna.digital26](https://www.instagram.com/emuna.digital26/)**.

```
Google Ads (búsqueda) ─┐
Meta Ads (IG + FB) ────┼──► mesamatch.com ──► /registro ──► cuenta de prueba ✅
Instagram orgánico ────┘         │
                                 └──► "Probar la carta" / Instagram (los que todavía no se deciden)

Medición:  sitio ──► dataLayer ──► Google Tag Manager ──┬─► Google Analytics 4
                                                       ├─► Google Ads (conversión)
                                                       └─► Pixel de Meta (portfolio de EMUNÁ)
```

## Qué ya está hecho en el sitio

- Tag Manager se carga en todas las páginas cuando existe la variable `NEXT_PUBLIC_GTM_ID` (en Vercel).
- El sitio envía estos eventos a la capa de datos (`dataLayer`):

| Evento | Cuándo | Datos | Se usa como |
|---|---|---|---|
| `click_crear_local` | Toca cualquier botón que lleva a /registro | `plan`, `desde`, `texto` | Micro-conversión |
| `click_probar_carta` | Abre la carta de prueba | `desde`, `texto` | Interés (Meta: ViewContent) |
| `click_instagram` | Va al Instagram | `desde`, `texto` | Interés |
| `sign_up` | **Creó su cuenta de prueba** | `plan`, `rubro`, `method` | **Conversión principal** (Ads + Meta CompleteRegistration) |
| `trial_iniciado` | Su local quedó armado (también después de confirmar el email) | `plan`, `rubro` | Meta StartTrial |

- En el pie de la página de inicio hay un enlace al Instagram, y otro en la pantalla "Revisá tu email" del registro.
- `docs/marketing/gtm-mesa-match.json` es un contenedor de GTM listo para importar, con todas las etiquetas armadas.

## Paso a paso (en este orden)

Usá la cuenta de Google de EMUNÁ para todo, así queda todo bajo la misma administración.

### 1. Google Analytics 4
1. analytics.google.com → **Administrar** → **Crear** → **Cuenta**: "EMUNÁ" (o usá la existente) → **Propiedad**: "Mesa Match", zona horaria Argentina, moneda ARS.
2. Sector: *Software / Internet*. Objetivo: *Generar clientes potenciales*.
3. **Flujo de datos web**: `https://mesamatch.com`, nombre "Mesa Match web". Dejá la medición mejorada activada.
4. Copiá el **ID de medición** (`G-XXXXXXXXXX`).
5. Después del paso 3 (cuando ya lleguen datos): **Administrar → Eventos clave** → marcar `sign_up` como evento clave
   (y `trial_iniciado` si querés seguirlo también).
6. **Administrar → Definiciones personalizadas**: crear dimensiones de evento `plan`, `rubro` y `desde`.

### 2. Google Tag Manager
1. tagmanager.google.com → **Crear cuenta**: "EMUNÁ" · Contenedor "mesamatch.com" · Plataforma **Web**.
2. Copiá el ID del contenedor (`GTM-XXXXXXX`). No hace falta pegar el código que te muestra: el sitio ya lo trae.
3. **Administrar → Importar contenedor** → elegí `docs/marketing/gtm-mesa-match.json` → Espacio de trabajo existente → **Combinar**.
4. En **Variables** completá las 4 constantes:
   - `GA4 - ID de medición` → el `G-…` del paso 1
   - `Meta - ID del Pixel` → del paso 4
   - `Ads - ID de conversión` y `Ads - Etiqueta conversión registro` → del paso 3
   (si todavía no tenés alguno, pausá esa etiqueta y publicá igual).
5. **Vista previa** (Tag Assistant) contra mesamatch.com, creá una cuenta de prueba y verificá que se dispare `sign_up`.
6. **Enviar → Publicar** ("v1 – GA4 + Ads + Meta").
7. En **Vercel** → proyecto de Mesa Match → *Settings → Environment Variables*: `NEXT_PUBLIC_GTM_ID = GTM-XXXXXXX`
   (Production) y **volvé a desplegar** (la variable se lee al compilar).

### 3. Google Ads
1. ads.google.com → crear cuenta **en modo experto** ("¿Sos un anunciante experto? Cambiar a modo experto")
   → "Crear una cuenta sin campaña". País Argentina, zona horaria Buenos Aires, moneda **ARS** (no se puede cambiar después).
2. Si EMUNÁ maneja varios clientes, conviene crear antes una cuenta de administrador (MCC) "EMUNÁ" y crear Mesa Match adentro.
3. **Herramientas → Vinculaciones → Google Analytics (GA4)** → vincular la propiedad "Mesa Match" (activar importación de audiencias).
4. **Objetivos → Conversiones → Nueva acción → Sitio web** → `mesamatch.com` → *Agregar manualmente*:
   nombre "Cuenta de prueba creada", categoría **Registro**, valor: usar el mismo valor (p. ej. lo que vale un cliente para vos), recuento **Uno**.
   → Elegir "Usar Google Tag Manager" → copiar **ID de conversión** y **Etiqueta** → pegarlos en GTM (paso 2.4).
5. Dejar esa acción como **principal**; las importadas de GA4 (si las importás) como secundarias, para no contar dos veces.

### 4. Meta (portfolio comercial de EMUNÁ)
Todo dentro de business.facebook.com → portfolio **EMUNÁ**:
1. **Configuración → Cuentas → Cuentas publicitarias → Agregar → Crear nueva**: "Mesa Match", zona horaria Buenos Aires, moneda ARS.
   Asignate como administradora y cargá el método de pago.
2. **Orígenes de datos → Conjuntos de datos (Pixels) → Agregar**: "Mesa Match – Web". Asignalo a la cuenta publicitaria "Mesa Match".
   Copiá el **ID del Pixel** → GTM (paso 2.4). Elegí "configurar manualmente / con un socio", no pegues el código: va por GTM.
3. **Seguridad de la marca → Dominios → Agregar** `mesamatch.com` → verificar con registro **TXT** en el DNS
   (en Vercel: *Domains → mesamatch.com → DNS Records*, o donde esté el DNS del dominio).
4. **Instagram**: en *Cuentas → Cuentas de Instagram* confirmá que **@emuna.digital26** esté en el portfolio y asignada a la cuenta publicitaria
   (si no, agregarla). La página de Facebook de EMUNÁ también.
5. **Administrador de eventos → Mesa Match – Web → Configuración de eventos agregados**: prioridad 1 `CompleteRegistration`, 2 `StartTrial`, 3 `ViewContent`.
6. Verificá en *Probar eventos* que llegue `CompleteRegistration` al crear una cuenta de prueba.

> Por qué Instagram de EMUNÁ y no uno propio de Mesa Match: es la cuenta que ya existe y tiene contenido. Si más adelante
> Mesa Match tiene su propio perfil, sólo cambia la constante `INSTAGRAM` en `src/lib/medicion.ts`.

## Campañas iniciales

Presupuesto sugerido para arrancar (ajustar): **60 % Meta / 40 % Google** durante 4 semanas, sin tocar nada los primeros 7 días.

### Google Ads – Búsqueda "Mesa Match – Sistemas gastronómicos"
- Ubicación: Argentina (o empezar por CABA + GBA). Idioma español. Red de búsqueda solamente (sin Display).
- Puja: **Maximizar conversiones** (cuando haya +15 conversiones/mes pasar a CPA objetivo).
- Grupos de anuncios y palabras clave (concordancia de frase):
  - **Carta QR**: "carta qr restaurante", "menu qr para bares", "menú digital qr", "carta digital heladería"
  - **Pedidos en mesa**: "pedidos desde la mesa", "sistema de comandas", "comandas digitales", "app para pedir en la mesa"
  - **Sistema por rubro**: "sistema para heladería", "sistema para cafetería", "sistema para restaurante", "software para bodegón", "sistema para pizzería"
  - **Gestión**: "sistema de caja para restaurante", "programa para gastronomía", "software gastronómico"
- Negativas: "gratis descargar", "curso", "trabajo", "empleo", "plantilla word", "imprimir", "excel".
- Anuncio de búsqueda adaptable (títulos ≤ 30 caracteres):
  - Carta QR para tu local · Pedidos desde la mesa · Probalo gratis sin tarjeta · Comandas directo a la barra ·
    Para heladerías y cafés · Listo en 15 minutos · Sistema para gastronómicos · Mesa Match
  - Descripciones: "El cliente pide con un QR y la comanda llega a la barra. Creá tu local gratis en 15 minutos." /
    "Carta digital con tus fotos, mapa de mesas y reportes de ventas. Sin tarjeta de crédito para probar."
- URL final: `https://mesamatch.com/?utm_source=google&utm_medium=cpc&utm_campaign=busqueda_sistemas`
- Extensiones: enlaces a *Planes* (`/#planes`), *Probar la carta*, *Crear mi local* (`/registro`).

### Meta Ads – desde la cuenta "Mesa Match" del portfolio EMUNÁ
1. **Campaña Clientes potenciales / Ventas (conversiones en el sitio)** → evento `CompleteRegistration`.
   - Público: Argentina (o CABA + GBA), 25–60 años. Intereses: *Restaurantes*, *Propietario de una pequeña empresa*, *Gastronomía*,
     *Heladería*, *Cafetería*, *Administradores de páginas de empresas*. Probar también **Advantage+ audiencia**.
   - Ubicaciones: Instagram Feed, Stories, Reels + Facebook Feed.
   - Identidad: página de EMUNÁ + **@emuna.digital26**.
   - URL: `https://mesamatch.com/registro?utm_source=meta&utm_medium=paid&utm_campaign=registro`
2. **Campaña de interacción / tráfico al perfil** (presupuesto chico) → objetivo *Visitas al perfil de Instagram*, con los mismos Reels:
   alimenta el Instagram para quienes primero quieren "conocer un poco más".
3. **Retargeting** (cuando haya 1.000+ visitas): visitantes del sitio 30 días + interacción con @emuna.digital26 90 días,
   **excluyendo** quienes ya dispararon `CompleteRegistration`. Mensaje: "Te quedó pendiente probarlo: 14 días gratis (o los que estén configurados), sin tarjeta".

Ideas de anuncios (Reels de 10–20 s):
- *"Sábado 21 h, 14 mesas y un solo mozo."* → el QR, la comanda que suena en la barra → "Probalo gratis".
- Por rubro: una versión heladería, una café, una bodegón/pizzería (el registro ya acepta `?rubro=` y arma la carta de ejemplo de ese rubro).
- Pantalla grabada del celular abriendo la carta de prueba.

## Cómo medir si funciona

| Métrica | Dónde | Meta inicial |
|---|---|---|
| Cuentas de prueba (`sign_up`) | GA4 → Eventos clave / Ads / Meta | Primer objetivo: 20 en el primer mes |
| Costo por cuenta de prueba | Ads y Meta | Comparar canal contra canal a las 2 semanas |
| % de visitas que tocan "Crear mi local" | GA4 (`click_crear_local` / usuarios) | > 8 % |
| % que termina el registro | `sign_up` / `click_crear_local` | > 35 %; si es menos, revisar el formulario |
| Clics a Instagram | GA4 `click_instagram` | Para ver cuánto pesa el "quiero conocer más" |

## Pendiente / a tener en cuenta
- Las cuentas (GA4, GTM, Google Ads, cuenta publicitaria y Pixel de Meta) tienen que crearse con la sesión de EMUNÁ:
  piden aceptar términos y cargar facturación, eso no se puede hacer desde el código.
- La **política de privacidad** está en `mesamatch.com/privacidad` (enlazada en el pie y en el registro): usar esa URL
  donde Google Ads y Meta la pidan. Si se suma otra herramienta de medición, actualizarla.
- Tag Manager no se carga cuando alguien entra directo a la carta de un local (`/m/…`): no medimos a los clientes de los locales.

## Correo de contacto (hola@mesamatch.com)
- **Enviar:** los correos del sistema salen por Resend (registros `send`, `rsend` y `resend._domainkey` en el DNS de Hostinger).
- **Recibir:** lo que llega a `hola@mesamatch.com` se reenvía gratis a `agency.emuna@gmail.com` con Forward Email
  (forwardemail.net). Está configurado sólo con DNS en Hostinger: MX `10 mx1.forwardemail.net` y `10 mx2.forwardemail.net`,
  y el TXT `forward-email=hola:agency.emuna@gmail.com`. Para sumar otra dirección: `forward-email=hola:…,ventas:…`.
- Ese TXT es público (cualquiera que consulte el DNS ve el Gmail de destino).
- Para **responder como hola@mesamatch.com** desde Gmail hace falta un servidor de envío (SMTP), por ejemplo el de Resend.
