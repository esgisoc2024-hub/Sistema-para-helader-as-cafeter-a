// Función "recomendaciones": la administradora de Mesa Match aplica un premio por recomendar.
// Devuelve por Mercado Pago el porcentaje del premio sobre el último cobro aprobado de la suscripción
// del local (que no haya usado ya otro premio). Solo la administradora puede llamarla.
import { createClient } from "npm:@supabase/supabase-js@2.58.0";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return responder({ error: "metodo_invalido" }, 405);

  const tokenMp = Deno.env.get("MP_ACCESS_TOKEN");
  if (!tokenMp) return responder({ error: "mp_no_configurado" }, 503);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Quién pide: tiene que ser administradora de la plataforma.
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: sesion, error: errSesion } = await admin.auth.getUser(token);
  if (errSesion || !sesion.user) return responder({ error: "no_autenticado" }, 401);
  const { data: esAdmin } = await admin.from("administradores").select("user_id").eq("user_id", sesion.user.id).maybeSingle();
  if (!esAdmin) return responder({ error: "sin_permiso" }, 403);

  let pedido: Record<string, unknown>;
  try { pedido = await req.json(); } catch { return responder({ error: "pedido_invalido" }, 400); }
  const idPremio = String(pedido.premio ?? "");
  if (!UUID.test(idPremio)) return responder({ error: "premio_invalido" }, 400);

  const { data: premio } = await admin.rpc("premio_para_aplicar", { p_premio: idPremio });
  if (!premio || premio.estado !== "pendiente") return responder({ error: "premio_invalido" }, 400);
  if (!premio.preapproval) return responder({ error: "premio_sin_suscripcion" }, 400);

  // Cobros de la suscripción del local en Mercado Pago.
  const mp = (ruta: string, init: RequestInit = {}) =>
    fetch(`https://api.mercadopago.com${ruta}`, {
      ...init,
      headers: { Authorization: `Bearer ${tokenMp}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    });
  const busq = await mp(`/authorized_payments/search?preapproval_id=${encodeURIComponent(premio.preapproval)}&limit=50`);
  const cobros = await busq.json().catch(() => ({}));
  if (!busq.ok) {
    console.error("Mercado Pago no devolvió los cobros", busq.status, JSON.stringify(cobros));
    return responder({ error: "mp_rechazo" }, 502);
  }
  // Pagos ya usados por otro premio: no se devuelve dos veces sobre el mismo cobro.
  const { data: usados } = await admin.from("recomendacion_premios").select("mp_pago_id").not("mp_pago_id", "is", null);
  const yaUsados = new Set((usados ?? []).map((u: { mp_pago_id: string }) => String(u.mp_pago_id)));
  type Cobro = { payment?: { id?: number | string; status?: string }; transaction_amount?: number; date_created?: string; debit_date?: string };
  const aprobados = ((cobros.results ?? []) as Cobro[])
    .filter((c) => c.payment?.id && c.payment.status === "approved" && !yaUsados.has(String(c.payment.id)))
    .sort((a, b) => String(b.debit_date ?? b.date_created ?? "").localeCompare(String(a.debit_date ?? a.date_created ?? "")));
  const cobro = aprobados[0];
  if (!cobro) return responder({ error: "premio_sin_cobro" }, 400);

  const monto = Math.round(Number(cobro.transaction_amount ?? 0) * Number(premio.porcentaje)) / 100;
  if (!(monto > 0)) return responder({ error: "premio_sin_cobro" }, 400);
  const pagoId = String(cobro.payment!.id);

  // Devolución parcial. La clave de idempotencia es el premio: si se toca dos veces, Mercado Pago devuelve una sola.
  const dev = await mp(`/v1/payments/${encodeURIComponent(pagoId)}/refunds`, {
    method: "POST",
    headers: { "X-Idempotency-Key": `premio-${idPremio}` },
    body: JSON.stringify({ amount: monto }),
  });
  const devolucion = await dev.json().catch(() => ({}));
  if (!dev.ok || !devolucion.id) {
    console.error("Mercado Pago rechazó la devolución", dev.status, JSON.stringify(devolucion));
    return responder({ error: "mp_rechazo", detalle: devolucion.message ?? null }, 502);
  }

  const { error } = await admin.rpc("premio_marcar_aplicado", {
    p_premio: idPremio, p_pago: pagoId, p_devolucion: String(devolucion.id), p_monto: monto,
  });
  if (error) {
    console.error("Devolución hecha pero no se pudo marcar el premio", idPremio, pagoId, devolucion.id, error.message);
    return responder({ error: "no_se_pudo_guardar" }, 500);
  }
  return responder({ ok: true, monto, local: premio.local });
});
