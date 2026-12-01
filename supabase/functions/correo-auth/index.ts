// Función "correo-auth": Supabase la llama (Send Email Hook) cada vez que tiene que mandar un correo de la cuenta
// —confirmar el email al registrarse, recuperar la contraseña, etc.— y la función lo manda por Resend con los
// textos que la administradora edita en /admin → Correos.
// Configuración en Supabase: Authentication → Hooks → "Send Email" → esta función, y el secreto que muestra
// el panel guardado como SEND_EMAIL_HOOK_SECRET en los secretos de las funciones.
import { createClient } from "npm:@supabase/supabase-js@2.58.0";
import { Webhook } from "npm:standardwebhooks@1.0.0";
import { armarCorreo, enviar, leerPlantillas, type TextoCorreo } from "../_shared/correo.ts";

const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });

// Textos de respaldo para los tipos que no se editan desde el panel.
const OTROS: Record<string, TextoCorreo> = {
  magiclink: { asunto: "Tu enlace para entrar a Mesa Match", titulo: "Entrá a Mesa Match", cuerpo: "Tocá el botón para entrar a tu cuenta.", boton: "Entrar" },
  email_change: { asunto: "Confirmá tu nuevo email", titulo: "Confirmá tu nuevo email", cuerpo: "Tocá el botón para confirmar el cambio de email de tu cuenta de Mesa Match.", boton: "Confirmar email" },
  invite: { asunto: "Te invitaron a Mesa Match", titulo: "Te invitaron a Mesa Match", cuerpo: "Tocá el botón para aceptar la invitación y elegir tu contraseña.", boton: "Aceptar invitación" },
  reauthentication: { asunto: "Tu código de Mesa Match", titulo: "Tu código de verificación", cuerpo: "Usá este código: **{codigo}**", boton: "" },
};
const CLAVE: Record<string, string> = { signup: "confirmar_cuenta", recovery: "recuperar_contrasena" };

Deno.serve(async (req) => {
  if (req.method !== "POST") return responder({ error: "metodo_invalido" }, 405);
  const cuerpo = await req.text();
  const secreto = (Deno.env.get("SEND_EMAIL_HOOK_SECRET") ?? "").replace(/^v1,whsec_/, "");
  if (!secreto) return responder({ error: { http_code: 500, message: "Falta SEND_EMAIL_HOOK_SECRET" } }, 500);

  let datos: { user: { email: string; user_metadata?: Record<string, unknown> };
    email_data: { token: string; token_hash: string; redirect_to: string; email_action_type: string; site_url: string } };
  try {
    datos = new Webhook(secreto).verify(cuerpo, Object.fromEntries(req.headers)) as typeof datos;
  } catch {
    return responder({ error: { http_code: 401, message: "Firma inválida" } }, 401);
  }

  const { user, email_data: e } = datos;
  const base = Deno.env.get("SUPABASE_URL")!;
  const enlace = `${base}/auth/v1/verify?token=${encodeURIComponent(e.token_hash)}&type=${encodeURIComponent(e.email_action_type)}` +
    `&redirect_to=${encodeURIComponent(e.redirect_to || Deno.env.get("APP_URL") || "https://mesamatch.com")}`;

  const admin = createClient(base, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
  const plantillas = await leerPlantillas(admin);
  const texto = plantillas[CLAVE[e.email_action_type] ?? ""] ?? OTROS[e.email_action_type] ?? OTROS.magiclink;
  const nombre = String(user.user_metadata?.nombre ?? "").trim();
  const { asunto, html } = armarCorreo(texto, { nombre: nombre || "", enlace, codigo: e.token });

  try {
    await enviar(user.email, asunto, html);
  } catch (err) {
    console.error("No se pudo mandar el correo de la cuenta", e.email_action_type, String(err));
    return responder({ error: { http_code: 500, message: "No se pudo mandar el correo" } }, 500);
  }
  return responder({});
});
