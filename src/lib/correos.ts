// Textos de los correos que manda Mesa Match. Se editan desde /admin → Correos y se guardan en la tabla
// plantillas_correo. Las funciones de Supabase (avisos y correo-auth) usan el mismo formato: ver
// supabase/functions/_shared/correo.ts, que repite armarHtml() para el servidor.
//
// Formato: {variable} se reemplaza por el dato; **texto** va en negrita; una línea en blanco separa párrafos.

export interface Plantilla {
  clave: string; nombre: string; descripcion: string; para: "cliente" | "admin";
  asunto: string; titulo: string; cuerpo: string; boton: string; variables: string[];
}

export const PLANTILLAS_BASE: Plantilla[] = [
  {
    clave: "confirmar_cuenta", nombre: "Confirmar la cuenta", para: "cliente",
    descripcion: "Le llega al dueño apenas crea su local, para confirmar el email.",
    asunto: "Confirmá tu cuenta de Mesa Match",
    titulo: "¡Bienvenido a Mesa Match, {nombre}!",
    cuerpo: "Gracias por crear tu local. Tocá el botón para confirmar tu email y empezar tu prueba gratis.\n\nSi no creaste una cuenta en Mesa Match, ignorá este correo.",
    boton: "Confirmar mi cuenta", variables: ["nombre", "enlace"],
  },
  {
    clave: "recuperar_contrasena", nombre: "Recuperar la contraseña", para: "cliente",
    descripcion: "Le llega al dueño cuando toca “Olvidé mi contraseña”.",
    asunto: "Elegí una contraseña nueva para Mesa Match",
    titulo: "Contraseña nueva",
    cuerpo: "Pediste cambiar la contraseña de tu cuenta de Mesa Match. Tocá el botón para elegir una nueva.\n\nSi no lo pediste vos, ignorá este correo: tu contraseña sigue igual.",
    boton: "Elegir contraseña nueva", variables: ["nombre", "enlace"],
  },
  {
    clave: "prueba_por_terminar", nombre: "La prueba está por terminar", para: "cliente",
    descripcion: "Le llega al dueño 3 días antes de que termine la prueba gratis.",
    asunto: "Tu prueba de Mesa Match termina el {fecha}",
    titulo: "Hola {duenio}, tu prueba está por terminar",
    cuerpo: "La prueba gratis de **{negocio}** termina el **{fecha}**.\n\nPara seguir usando la carta QR, la barra y todo lo que ya cargaste, elegí tu plan: {planes}. Se paga con Mercado Pago, mes a mes y sin permanencia.",
    boton: "Elegir mi plan", variables: ["duenio", "negocio", "fecha", "planes", "enlace"],
  },
  {
    clave: "prueba_terminada", nombre: "Terminó la prueba", para: "cliente",
    descripcion: "Le llega al dueño el día que termina la prueba gratis sin haberse suscripto.",
    asunto: "Terminó tu prueba de Mesa Match",
    titulo: "Terminó tu prueba gratis",
    cuerpo: "La prueba de **{negocio}** terminó el {fecha}. Tu carta QR sigue andando hasta el **{fecha_pausa}**; después se pausa hasta que elijas un plan.\n\nPlanes: {planes}. No perdés nada de lo que cargaste.",
    boton: "Elegir mi plan", variables: ["duenio", "negocio", "fecha", "fecha_pausa", "planes", "enlace"],
  },
  {
    clave: "admin_prueba_terminada", nombre: "Aviso para vos: terminó una prueba", para: "admin",
    descripcion: "Te llega a vos cuando un local termina la prueba sin suscribirse.",
    asunto: "Terminó la prueba de {negocio}",
    titulo: "Terminó la prueba de {negocio}",
    cuerpo: "Dueño: {duenio}, {email}{whatsapp}\n\nPidió el plan {plan} al registrarse. La carta se pausa el {fecha_pausa} si no se suscribe.",
    boton: "Ver en Mis locales", variables: ["negocio", "duenio", "email", "whatsapp", "plan", "fecha_pausa", "enlace"],
  },
  {
    clave: "admin_pago_recibido", nombre: "Aviso para vos: pago recibido", para: "admin",
    descripcion: "Te llega a vos cuando Mercado Pago aprueba el cobro de un local.",
    asunto: "Pago recibido: {negocio} ({plan})",
    titulo: "{negocio} pagó su plan {plan}",
    cuerpo: "Mercado Pago aprobó el cobro. Queda activo hasta el {fecha}.\n\nDueño: {duenio}, {email}{whatsapp}",
    boton: "Ver en Mis locales", variables: ["negocio", "plan", "fecha", "duenio", "email", "whatsapp", "enlace"],
  },
  {
    clave: "admin_baja", nombre: "Aviso para vos: baja de suscripción", para: "admin",
    descripcion: "Te llega a vos cuando un local cancela o pausa su suscripción en Mercado Pago.",
    asunto: "{negocio} canceló o pausó su suscripción",
    titulo: "{negocio} dio de baja su suscripción",
    cuerpo: "Mercado Pago informa la suscripción como “{estado_mp}”. Sigue activo hasta {hasta} y después entra en los días de gracia.\n\nDueño: {duenio}, {email}{whatsapp}",
    boton: "Ver en Mis locales", variables: ["negocio", "estado_mp", "hasta", "duenio", "email", "whatsapp", "enlace"],
  },
];

/** Qué significa cada variable (se muestra al editar). */
export const AYUDA_VARIABLES: Record<string, string> = {
  nombre: "nombre de la persona", duenio: "nombre del dueño", negocio: "nombre del local", fecha: "fecha principal del aviso",
  fecha_pausa: "fecha en que se pausa la carta", planes: "precios de los planes", plan: "plan (Mesa, Mesa Match o Mesa Match PRO)",
  email: "email del dueño", whatsapp: "WhatsApp del dueño, si lo cargó", estado_mp: "estado en Mercado Pago",
  hasta: "hasta cuándo sigue activo", enlace: "dirección del botón",
};

/** Datos de ejemplo para la vista previa. */
export const EJEMPLO: Record<string, string> = {
  nombre: "Dai", duenio: "Dai", negocio: "Heladería Desire", fecha: "14 de diciembre", fecha_pausa: "16 de diciembre",
  planes: "Mesa $39.900, Mesa Match $69.900 o Mesa Match PRO $109.900 por mes", plan: "Mesa Match PRO", email: "dai@ejemplo.com", whatsapp: ", WhatsApp 11 5555-5555",
  estado_mp: "cancelled", hasta: "el 30 de diciembre", enlace: "https://mesamatch.com",
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const completar = (texto: string, datos: Record<string, string>) =>
  esc(texto).replace(/\{(\w+)\}/g, (_, k: string) => esc(datos[k] ?? "")).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");

/** Arma el asunto y el HTML del correo (igual que en el servidor). */
export function armarCorreo(p: Pick<Plantilla, "asunto" | "titulo" | "cuerpo" | "boton">, datos: Record<string, string>) {
  const asunto = p.asunto.replace(/\{(\w+)\}/g, (_, k: string) => datos[k] ?? "");
  const parrafos = p.cuerpo.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)
    .map((x) => `<p style="font-size:15px;line-height:1.55;margin:0 0 14px">${completar(x, datos).replace(/\n/g, "<br>")}</p>`).join("");
  const boton = p.boton.trim() && datos.enlace
    ? `<p style="margin:26px 0"><a href="${esc(datos.enlace)}" style="display:inline-block;background:#1c4a36;color:#ffffff;padding:13px 22px;border-radius:10px;text-decoration:none;font-weight:bold">${completar(p.boton, datos)}</a></p>`
    : "";
  const html = `<div style="background:#eceee7;padding:28px 12px"><div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:auto;background:#ffffff;border-radius:16px;padding:28px;color:#10221a">
<p style="margin:0 0 18px;font-weight:800;font-size:18px;color:#1c4a36">Mesa Match</p>
<h1 style="font-size:22px;line-height:1.25;margin:0 0 16px">${completar(p.titulo, datos)}</h1>
${parrafos}${boton}
<p style="margin:24px 0 0;font-size:12px;color:#4f6158">Mesa Match · Pedidos en mesa para gastronómicos · mesamatch.com</p>
</div></div>`;
  return { asunto, html };
}
