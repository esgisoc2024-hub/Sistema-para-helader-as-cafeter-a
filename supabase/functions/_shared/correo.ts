// Arma los correos de Mesa Match con los textos de la tabla plantillas_correo (los edita la administradora
// desde /admin → Correos). Es la misma cuenta que src/lib/correos.ts usa para la vista previa del panel.
// deno-lint-ignore-file no-explicit-any

export interface TextoCorreo { asunto: string; titulo: string; cuerpo: string; boton: string }

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const completar = (texto: string, datos: Record<string, string>) =>
  esc(texto).replace(/\{(\w+)\}/g, (_, k: string) => esc(datos[k] ?? "")).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");

export function armarCorreo(p: TextoCorreo, datos: Record<string, string>) {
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

/** Lee todos los textos de una vez (clave → texto). */
export async function leerPlantillas(admin: any): Promise<Record<string, TextoCorreo>> {
  const { data } = await admin.from("plantillas_correo").select("clave, asunto, titulo, cuerpo, boton");
  return Object.fromEntries(((data ?? []) as (TextoCorreo & { clave: string })[]).map((p) => [p.clave, p]));
}

/**
 * Remitente de los correos: AVISOS_REMITENTE si es válido y es de mesamatch.com (el dominio verificado en Resend);
 * si no, "Mesa Match <hola@mesamatch.com>". Así un secreto mal escrito no deja a nadie sin su correo.
 */
const REMITENTE_BASE = "Mesa Match <hola@mesamatch.com>";
export const remitente = () => {
  const r = (Deno.env.get("AVISOS_REMITENTE") ?? "").trim().replace(/^["']+|["']+$/g, "").trim();
  const valido = /^(?:[^<>@]+\s)?<[^\s<>@]+@mesamatch\.com>$|^[^\s<>@]+@mesamatch\.com$/i.test(r);
  return valido ? r : REMITENTE_BASE;
};

export async function enviar(para: string, asunto: string, html: string, idempotencia?: string, de?: string) {
  const clave = Deno.env.get("RESEND_API_KEY");
  if (!clave) throw new Error("resend_sin_configurar");
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${clave}`, "Content-Type": "application/json", ...(idempotencia ? { "Idempotency-Key": idempotencia } : {}) },
    body: JSON.stringify({ from: de ?? remitente(), to: [para], subject: asunto, html }),
  });
  if (!r.ok) throw new Error(`resend_${r.status}: ${await r.text()}`);
}
