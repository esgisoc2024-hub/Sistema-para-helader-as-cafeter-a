// Función "club": manda por email (Resend) la promo del Club del local a los socios que no vienen hace días.
//  - El dueño la llama desde /panel/club con su sesión ({ dias }): manda a los de su local.
//  - El cron diario la llama con el header x-avisos-secreto: manda los automáticos de todos los locales que los activaron.
// Cada email sale con el nombre y el color del local, un botón a la tarjeta del socio y el link para darse de baja.
import { createClient } from "npm:@supabase/supabase-js@2.58.0";
import { enviar, remitente } from "../_shared/correo.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });

interface Config { promo: string; promo_codigo: string; promo_vence: string | null; promo_mensaje: string; titulo: string }
interface Socio { id: string; token: string; nombre: string; email: string }
interface Lote { negocio: string; color: string | null; logo_url: string | null; config: Config; socios: Socio[] }

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const fecha = (iso: string | null) =>
  iso ? new Date(iso + "T12:00:00").toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" }) : "";
const colorValido = (c: string | null) => (c && /^#[0-9a-fA-F]{6}$/.test(c) ? c : "#c8203f");

/** El mensaje del dueño con {nombre}, {local}, {codigo} y {vence} reemplazados. */
export function completarMensaje(m: string, nombre: string, local: string, c: Config) {
  return m.replaceAll("{nombre}", nombre).replaceAll("{local}", local).replaceAll("{codigo}", c.promo_codigo)
    .replaceAll("{vence}", fecha(c.promo_vence) || "agotar stock");
}

function armar(l: Lote, s: Socio, appUrl: string) {
  const color = colorValido(l.color);
  const nombre = s.nombre.split(" ")[0];
  const tarjeta = `${appUrl}/club/${s.token}`;
  const texto = completarMensaje(l.config.promo_mensaje, nombre, l.negocio, l.config);
  const logo = l.logo_url && /^https:\/\//.test(l.logo_url)
    ? `<img src="${esc(l.logo_url)}" alt="" width="48" height="48" style="border-radius:12px;object-fit:contain;background:#fff;margin:0 0 12px">` : "";
  const html = `<div style="background:#f4efed;padding:28px 12px"><div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:auto;background:#ffffff;border-radius:16px;overflow:hidden;color:#2e1f1c">
<div style="background:${color};color:#ffffff;padding:22px 28px">${logo}<p style="margin:0;font-weight:800;font-size:20px">${esc(l.negocio)}</p><p style="margin:4px 0 0;font-size:14px;opacity:.9">${esc(l.config.titulo)}</p></div>
<div style="padding:26px 28px">
<h1 style="font-size:22px;line-height:1.25;margin:0 0 14px">${esc(l.config.promo)}, ${esc(nombre)}</h1>
<p style="font-size:15px;line-height:1.55;margin:0 0 18px">${esc(texto).replace(/\n/g, "<br>")}</p>
<p style="margin:0 0 6px;font-size:13px;color:#76645f">Mostrá este código en el local:</p>
<p style="display:inline-block;margin:0 0 22px;border:2px dashed ${color};border-radius:10px;padding:10px 18px;font-size:22px;font-weight:800;letter-spacing:.08em;color:${color}">${esc(l.config.promo_codigo)}</p>
<p style="margin:0 0 22px"><a href="${esc(tarjeta)}" style="display:inline-block;background:${color};color:#ffffff;padding:13px 22px;border-radius:10px;text-decoration:none;font-weight:bold">Ver mi tarjeta de sellos</a></p>
<p style="margin:0;font-size:12px;color:#76645f">Te llega porque te sumaste al ${esc(l.config.titulo)}. <a href="${esc(tarjeta)}?baja=1" style="color:#76645f">No quiero recibir más promos</a>.</p>
</div></div></div>`;
  return { asunto: `${l.config.promo} en ${l.negocio}`, html };
}

/** "Café Luna <hola@mesamatch.com>": el nombre del local con la dirección verificada de Mesa Match. */
function remitenteDe(negocio: string) {
  const r = remitente();
  const dir = r.match(/<([^>]+)>/)?.[1] ?? r;
  return `${negocio.replace(/[<>"@\r\n]/g, "").slice(0, 60)} <${dir}>`;
}

async function mandarLote(l: Lote, appUrl: string) {
  let enviados = 0;
  for (const s of l.socios) {
    const { asunto, html } = armar(l, s, appUrl);
    try {
      await enviar(s.email, asunto, html, `club-${s.id}-${new Date().toISOString().slice(0, 10)}`, remitenteDe(l.negocio));
      enviados++;
    } catch (err) { console.error("Resend rechazó el email del club", s.id, String(err)); }
  }
  return enviados;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!;
  const appUrl = (Deno.env.get("APP_URL") ?? "https://mesamatch.com").replace(/\/$/, "");
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
  const sinResend = !Deno.env.get("RESEND_API_KEY");

  // Cron: automáticos de todos los locales.
  const secretoHeader = req.headers.get("x-avisos-secreto");
  if (secretoHeader) {
    const { data: secreto } = await admin.rpc("avisos_clave");
    if (!secreto || secretoHeader !== secreto) return responder({ error: "sin_permiso" }, 401);
    if (sinResend) return responder({ enviados: 0, motivo: "resend_sin_configurar" });
    const { data, error } = await admin.rpc("club_envios_automaticos");
    if (error) return responder({ error: "no_se_pudo_leer" }, 500);
    let enviados = 0;
    for (const l of (data ?? []) as Lote[]) enviados += await mandarLote(l, appUrl);
    return responder({ enviados });
  }

  // Dueño desde el panel: la base verifica que sea el dueño de un local Premium.
  const auth = req.headers.get("Authorization");
  if (!auth) return responder({ error: "sin_permiso" }, 401);
  if (sinResend) return responder({ error: "resend_sin_configurar" }, 503);
  const usuario = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } }, auth: { persistSession: false, autoRefreshToken: false },
  });
  const cuerpo = await req.json().catch(() => ({}));
  const dias = Math.max(0, Math.min(365, Number(cuerpo?.dias) || 0));
  const { data, error } = await usuario.rpc("club_preparar_envio", { p_dias: dias });
  if (error) return responder({ error: error.message.includes("sin_permiso") ? "sin_permiso" : "no_se_pudo_leer" }, 403);
  const lote = data as Lote;
  const enviados = await mandarLote(lote, appUrl);
  return responder({ enviados, elegidos: lote.socios.length });
});
