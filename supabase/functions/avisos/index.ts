// Función "avisos": manda por email (Resend) los avisos pendientes de prueba, pagos y bajas.
// La llama el cron diario (y el webhook de Mercado Pago) con el header x-avisos-secreto (clave guardada en Vault).
// Si todavía no hay RESEND_API_KEY, no manda nada y los avisos quedan esperando (hasta 7 días).
// Los textos salen de plantillas_correo (se editan en /admin → Correos).
import { createClient } from "npm:@supabase/supabase-js@2.58.0";
import { armarCorreo, enviar, leerPlantillas } from "../_shared/correo.ts";

const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });

interface Aviso {
  id: number; tipo: string; negocio: string; telefono: string | null; plan_solicitado: string | null; mp_plan: string | null;
  prueba_hasta: string | null; gracia_hasta: string | null; pagado_hasta: string | null; referencia: string;
  email_duenio: string | null; duenio: string | null; email_admin: string; precios: { inicial?: number; basico: number; premium: number };
}

const fecha = (iso: string | null) =>
  iso ? new Date(iso + "T12:00:00").toLocaleDateString("es-AR", { day: "numeric", month: "long" }) : "";
const pesos = (n: number) => "$" + Number(n).toLocaleString("es-AR", { maximumFractionDigits: 0 });
const NOMBRES: Record<string, string> = { inicial: "Mesa", basico: "Mesa Match", premium: "Mesa Match PRO" };
const plan = (p: string | null) => NOMBRES[p ?? "basico"] ?? NOMBRES.basico;
// Qué texto usa cada aviso y para quién es. Los textos se editan en /admin → Correos.
const CLAVE: Record<string, string> = {
  por_vencer: "prueba_por_terminar", vencio: "prueba_terminada", vencio_admin: "admin_prueba_terminada",
  pago_admin: "admin_pago_recibido", baja_admin: "admin_baja",
};

function datosDe(a: Aviso, appUrl: string): { para: string | null; datos: Record<string, string> } {
  const paraAdmin = a.tipo.endsWith("_admin");
  return {
    para: paraAdmin ? a.email_admin : a.email_duenio,
    datos: {
      duenio: a.duenio ?? "", nombre: a.duenio ?? "", negocio: a.negocio, email: a.email_duenio ?? "",
      whatsapp: a.telefono ? `, WhatsApp ${a.telefono}` : "",
      planes: `${a.precios.inicial ? `${NOMBRES.inicial} ${pesos(a.precios.inicial)}, ` : ""}${NOMBRES.basico} ${pesos(a.precios.basico)} o ${NOMBRES.premium} ${pesos(a.precios.premium)} por mes`,
      plan: plan(a.tipo === "vencio_admin" ? a.plan_solicitado : a.mp_plan),
      fecha: fecha(a.tipo === "pago_admin" ? a.referencia : a.prueba_hasta),
      fecha_pausa: fecha(a.gracia_hasta),
      estado_mp: a.referencia.split(":")[0],
      hasta: a.pagado_hasta ? `el ${fecha(a.pagado_hasta)}` : "su último pago",
      enlace: paraAdmin ? `${appUrl}/admin` : `${appUrl}/panel/suscripcion`,
    },
  };
}

Deno.serve(async (req) => {
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // La clave vive en Vault ('avisos_secreto'); la usan el cron y el webhook de Mercado Pago.
  const { data: secreto } = await admin.rpc("avisos_clave");
  if (!secreto || req.headers.get("x-avisos-secreto") !== secreto) return responder({ error: "sin_permiso" }, 401);
  const { data, error } = await admin.rpc("avisos_pendientes");
  if (error) return responder({ error: "no_se_pudo_leer" }, 500);
  const pendientes = (data ?? []) as Aviso[];

  if (!Deno.env.get("RESEND_API_KEY")) return responder({ pendientes: pendientes.length, enviados: 0, motivo: "resend_sin_configurar" });
  const appUrl = (Deno.env.get("APP_URL") ?? "https://mesamatch.com").replace(/\/$/, "");
  const plantillas = await leerPlantillas(admin);

  let enviados = 0;
  for (const a of pendientes) {
    const texto = plantillas[CLAVE[a.tipo] ?? ""];
    const { para, datos } = datosDe(a, appUrl);
    if (!texto || !para) { await admin.rpc("marcar_aviso_enviado", { p_id: a.id }); continue; }
    const { asunto, html } = armarCorreo(texto, datos);
    try {
      await enviar(para, asunto, html, `aviso-${a.id}`);
      await admin.rpc("marcar_aviso_enviado", { p_id: a.id }); enviados++;
    } catch (err) { console.error("Resend rechazó el aviso", a.id, String(err)); }
  }
  return responder({ pendientes: pendientes.length, enviados });
});
