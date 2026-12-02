# Meta Ads de Mesa Match: instrucciones para Claude en Chrome

Copiá todo lo que está debajo de la línea y pegalo en Claude en Chrome con business.facebook.com abierto.

---

Trabajá en business.facebook.com con mi sesión, dentro del portfolio comercial de EMUNÁ, para Mesa Match (mesamatch.com).
Reglas para todo el trabajo:
- **No publiques nada, no actives nada y no cargues ningún medio de pago.** Todo queda en borrador o en pausa.
- Si algo no coincide con estas instrucciones (un nombre, un interés que no existe, una opción que no aparece), **pará y preguntame**.
- Andá anotando lo que encontrás y lo que creás para el resumen final.

## 1. Cuenta publicitaria
1. Andá a Configuración del negocio → Cuentas → Cuentas publicitarias. Anotá todas las que hay (nombre e ID).
2. Si ya existe una llamada "Mesa Match", usala y no crees otra.
3. Si no existe, prepará la creación con estos datos y **mostrámelos y esperá mi OK antes de confirmar**:
   - Nombre: Mesa Match
   - Zona horaria: America/Argentina/Buenos_Aires (GMT-3)
   - Moneda: ARS (peso argentino)
   - Uso: para mi negocio (el portfolio de EMUNÁ)
   - Persona asignada: yo, con control total (administradora)
4. Cuando Meta pida el método de pago, **saltealo** ("Ahora no" o cerrar). Lo cargo yo.

## 2. Píxel
1. Andá a Orígenes de datos → Conjuntos de datos. Si ya hay uno de Mesa Match o de mesamatch.com, usá ese.
2. Si no hay, creá uno llamado **Mesa Match** (tipo web). Si te ofrece instalar el código, elegí "lo hago después" o la opción manual: el código ya está en el sitio a través de Google Tag Manager.
3. Anotá el **ID del píxel** (número de 15 o 16 dígitos).

## 3. Conectar el píxel
1. Decime qué cuentas publicitarias hay en el portfolio y **esperá mi OK**.
2. En el píxel → Cuentas conectadas → Agregar: conectá la cuenta Mesa Match y las otras que yo apruebe.

## 4. Dominio
1. Andá a Seguridad de la marca → Dominios. Fijate si **mesamatch.com** aparece y si está verificado.
2. Si no aparece, agregalo. Si no está verificado, elegí el método **"Agregar una metaetiqueta"** y copiame la etiqueta completa
   (`<meta name="facebook-domain-verification" content="…" />`). **No toques "Verificar"**: primero la cargo en el sitio.
3. Si te deja elegir entre la metaetiqueta y un registro TXT en el DNS, pasame también el TXT.

## 5. Campañas en borrador (Administrador de anuncios, cuenta Mesa Match)
Datos comunes a las 3 campañas:
- Fechas: del **4/1/2027 00:00 al 31/1/2027 23:59** (hora de Buenos Aires).
- **Presupuesto en cada conjunto de anuncios** (presupuesto total del conjunto). Desactivá el presupuesto de campaña (Advantage+).
- Ubicación AMBA: Ciudad Autónoma de Buenos Aires + Gran Buenos Aires (si no aparece "Gran Buenos Aires", usá la ciudad de Buenos Aires con radio de 40 km).
- Idioma: español. Categoría especial de anuncios: ninguna.
- Identidad: página de Facebook de EMUNÁ y cuenta de Instagram **@emuna.digital26**.
- Píxel: Mesa Match (el del paso 2).
- Al terminar cada campaña: **dejala en pausa, guardala como borrador y no toques "Publicar"**.

### M1 · Reconocimiento — objetivo Alcance — $200.000
| Conjunto | Público | Presupuesto total |
|---|---|---|
| M1A Intereses dueños gastronómicos | AMBA, 25 a 60 años. Intereses: Restaurantes, Cafetería, Heladería, Gastronomía, Pizzería, Bar. Comportamiento: Propietarios de pequeñas empresas / Administradores de páginas de negocios | $120.000 |
| M1B Advantage+ amplio | AMBA, 25 a 60 años, sin intereses (público Advantage+) | $80.000 |

Frecuencia máxima (si te deja): 2 impresiones cada 7 días.

### M2 · Consideración web — objetivo Tráfico, visitas a la página de destino — $120.000
| Conjunto | Público | Presupuesto total |
|---|---|---|
| M2A Retargeting 30 días | Público personalizado nuevo "Visitantes mesamatch.com 30 días" (fuente: píxel Mesa Match, todas las visitas, 30 días). **Excluir** a quienes hicieron CompleteRegistration (180 días) | $48.000 |
| M2B Intereses software gastronómico | AMBA, 25 a 60 años. Probá estos intereses (usá los que existan): Software de punto de venta, Sistemas de gestión de restaurantes, Software para pequeñas empresas, Restaurantes + Propietarios de pequeñas empresas. Si ninguno existe, preguntame | $72.000 |

- URL del sitio: `https://mesamatch.com/?utm_source=meta&utm_medium=paid&utm_campaign=m2_trafico&utm_content={{adset.name}}`
- Botón: Más información.

### M3 · Consideración WhatsApp — objetivo Interacción, mensajes a WhatsApp — $80.000
Antes de empezar, fijate si la página de EMUNÁ tiene un número de WhatsApp Business conectado. **Si no tiene, no crees M3 y avisame.**
| Conjunto | Público | Presupuesto total |
|---|---|---|
| M3A Retargeting interacción 30 días | Público personalizado nuevo "Interacción IG + FB 30 días": personas que interactuaron con @emuna.digital26 y con la página de EMUNÁ en los últimos 30 días | $40.000 |
| M3B Intereses dueños gastronómicos | Igual que M1A | $40.000 |

- Mensaje de bienvenida: "¡Hola! 👋 Contame qué tipo de local tenés y te muestro cómo funciona Mesa Match."
- Preguntas frecuentes: "¿Cuánto cuesta?" · "¿Cómo funciona el QR?" · "Quiero probarlo gratis".

**Total: $400.000** (M1 $200.000 + M2 $120.000 + M3 $80.000).

### Anuncios (texto listo; las imágenes o videos los subo yo)
Creá un anuncio por conjunto con estos textos. Si Meta no te deja guardar el borrador sin imagen, dejá los conjuntos sin anuncio y pasame los textos en el resumen.

**M1 (Alcance)**
- Texto principal: "Sábado a la noche, salón lleno y un solo mozo. Con Mesa Match tus clientes piden desde la mesa con un QR y la comanda llega directo a la barra. Pensado para heladerías, cafeterías, bodegones y restaurantes."
- Título: "Que nadie en tu salón espere de más"

**M2 (Tráfico)**
- Texto principal: "Carta QR con tus fotos, comandas en la barra, mapa de mesas y reportes de ventas. Creá tu local en 15 minutos y probalo gratis, sin tarjeta."
- Título: "Probá Mesa Match gratis"
- Descripción: "Sin tarjeta de crédito"

**M3 (WhatsApp)**
- Texto principal: "¿Tenés un local gastronómico y querés ordenar los pedidos? Escribinos por WhatsApp y te mostramos Mesa Match en 5 minutos."
- Título: "Hablemos por WhatsApp"

## 6. Resumen final
Pasame:
1. Qué cuentas publicitarias y qué píxeles había antes.
2. Qué creaste (con los IDs).
3. El **ID del píxel**.
4. El estado de mesamatch.com y la **metaetiqueta** si hace falta.
5. Las campañas, los conjuntos y los anuncios en borrador, con su presupuesto, y cualquier cosa que no se pudo hacer y por qué.
