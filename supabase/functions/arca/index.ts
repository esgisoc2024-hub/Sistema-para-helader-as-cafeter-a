// Función "arca": factura electrónica con ARCA, conexión directa (WSAA + WSFEv1).
// Acciones:
//   generar_clave        (dueño)  genera la clave privada (queda cifrada en Vault) y devuelve el pedido de certificado (CSR) para subir a ARCA.
//   guardar_certificado  (dueño)  guarda el certificado que bajó de ARCA, si corresponde a la clave y al CUIT.
//   probar               (dueño)  se conecta a ARCA y trae el último número de factura.
//   facturar             (equipo) factura una cuenta ya cobrada (mesa o venta de mostrador). El total sale de los pagos, no del navegador.
//   anular               (dueño)  hace la nota de crédito de una factura.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.58.0";
import {
  COND, NOTA_CREDITO, TOPE_SIN_IDENTIFICAR, URLS, accionWsfe, caeXml, fechaHoyAR, firmarTra, generarClaveYCsr, importes, leerCae,
  leerLogin, leerUltimo, loginCmsXml, revisarCertificado, tipoFactura, traXml, ultimoXml, type Ambiente, type Auth,
} from "./lib.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Fiscal {
  negocio_id: string; cuit: string; razon_social: string; condicion: "monotributo" | "responsable_inscripto"; punto_venta: number;
  ambiente: Ambiente; csr: string | null; certificado: string | null; clave_id: string | null;
}

class ErrorArca extends Error {}

async function soap(url: string, accion: string, cuerpo: string) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/xml; charset=utf-8", SOAPAction: `"${accion}"` },
    body: cuerpo,
    signal: AbortSignal.timeout(25_000),
  }).catch((e) => { throw new ErrorArca(`No se pudo conectar con ARCA (${e instanceof Error ? e.message : e})`); });
  return await r.text();
}

/** Ticket de acceso (12 h). Se reutiliza el guardado: ARCA no da otro mientras esté vigente. */
async function acceso(admin: SupabaseClient, f: Fiscal): Promise<Auth> {
  const { data: t } = await admin.from("arca_tokens").select("token, sign, vence")
    .eq("negocio_id", f.negocio_id).eq("ambiente", f.ambiente).maybeSingle();
  if (t && new Date(t.vence).getTime() > Date.now() + 5 * 60_000) return { token: t.token, sign: t.sign, cuit: f.cuit };
  if (!f.certificado) throw new ErrorArca("falta_certificado");
  const { data: clave } = await admin.rpc("arca_clave", { p_negocio: f.negocio_id });
  if (!clave) throw new ErrorArca("falta_certificado");
  const cms = firmarTra(traXml("wsfe"), f.certificado, clave as string);
  const r = leerLogin(await soap(URLS[f.ambiente].wsaa, "", loginCmsXml(cms)));
  if (!r.ok) {
    if (/TA valido/i.test(r.error)) throw new ErrorArca("ARCA ya dio un permiso hace un rato y todavía no venció. Probá de nuevo en unos minutos.");
    throw new ErrorArca(r.error);
  }
  await admin.from("arca_tokens").upsert({ negocio_id: f.negocio_id, ambiente: f.ambiente, token: r.token, sign: r.sign, vence: new Date(r.vence).toISOString() });
  return { token: r.token, sign: r.sign, cuit: f.cuit };
}

async function ultimo(f: Fiscal, a: Auth, tipo: number) {
  const r = leerUltimo(await soap(URLS[f.ambiente].wsfe, accionWsfe("FECompUltimoAutorizado"), ultimoXml(a, f.punto_venta, tipo)));
  if (!r.ok) throw new ErrorArca(r.error);
  return r.numero;
}

/** Pide el CAE. Si otro cobro tomó el mismo número al mismo tiempo (10016), reintenta una vez con el siguiente. */
async function emitir(f: Fiscal, a: Auth, c: Omit<Parameters<typeof caeXml>[1], "numero" | "fecha" | "pv">) {
  for (let intento = 0; intento < 2; intento++) {
    const numero = (await ultimo(f, a, c.tipo)) + 1;
    const fecha = fechaHoyAR();
    const r = leerCae(await soap(URLS[f.ambiente].wsfe, accionWsfe("FECAESolicitar"), caeXml(a, { ...c, pv: f.punto_venta, numero, fecha })));
    if (r.ok) return { numero, fecha, cae: r.cae, vence: r.vence };
    if (intento === 0 && r.errores.some((e) => e.startsWith("10016"))) continue;
    throw new ErrorArca(r.error);
  }
  throw new ErrorArca("ARCA rechazó la factura");
}

const fechaIso = (aaaammdd: string) => `${aaaammdd.slice(0, 4)}-${aaaammdd.slice(4, 6)}-${aaaammdd.slice(6, 8)}`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return responder({ error: "metodo_invalido" }, 405);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: sesion, error: errSesion } = await admin.auth.getUser(jwt);
  if (errSesion || !sesion.user) return responder({ error: "no_autenticado" }, 401);
  const { data: yo } = await admin.from("usuarios").select("id, negocio_id, rol").eq("id", sesion.user.id).maybeSingle();
  if (!yo) return responder({ error: "sin_permiso" }, 403);
  const { data: puede } = await admin.rpc("facturacion_disponible", { p_negocio: yo.negocio_id });
  if (!puede) return responder({ error: "sin_facturacion" }, 403);

  let p: Record<string, unknown>;
  try { p = await req.json(); } catch { return responder({ error: "pedido_invalido" }, 400); }
  const accion = String(p.accion ?? "");
  const esDuenio = yo.rol === "duenio";
  if (["generar_clave", "guardar_certificado", "probar", "anular"].includes(accion) && !esDuenio) return responder({ error: "sin_permiso" }, 403);

  const { data: f } = await admin.from("fiscal_config").select("*").eq("negocio_id", yo.negocio_id).maybeSingle<Fiscal>();
  if (!f) return responder({ error: "faltan_datos_fiscales" }, 400);

  try {
    if (accion === "generar_clave") {
      const { clave, csr } = generarClaveYCsr({ cuit: f.cuit, razonSocial: f.razon_social, alias: `mesamatch${f.punto_venta}` });
      const { error } = await admin.rpc("arca_guardar_clave", { p_negocio: f.negocio_id, p_clave: clave, p_csr: csr });
      if (error) throw error;
      return responder({ csr });
    }

    if (accion === "guardar_certificado") {
      const { data: clave } = await admin.rpc("arca_clave", { p_negocio: f.negocio_id });
      if (!clave) return responder({ error: "falta_pedido_certificado" }, 400);
      const r = revisarCertificado(String(p.certificado ?? ""), clave as string, f.cuit);
      if (!r.ok) return responder({ error: r.error }, 400);
      await admin.from("fiscal_config").update({ certificado: r.pem, certificado_vence: r.vence, conectado_at: null, actualizado_at: new Date().toISOString() })
        .eq("negocio_id", f.negocio_id);
      await admin.from("arca_tokens").delete().eq("negocio_id", f.negocio_id);
      return responder({ ok: true, vence: r.vence });
    }

    if (accion === "probar") {
      const a = await acceso(admin, f);
      const tipo = f.condicion === "monotributo" ? 11 : 6;
      const n = await ultimo(f, a, tipo);
      await admin.from("fiscal_config").update({ conectado_at: new Date().toISOString() }).eq("negocio_id", f.negocio_id);
      return responder({ ok: true, ultimo: n, tipo });
    }

    if (accion === "facturar") {
      const cuenta = String(p.cuenta ?? "");
      if (!UUID.test(cuenta)) return responder({ error: "pedido_invalido" }, 400);
      const { data: tot } = await admin.rpc("arca_total_cuenta", { p_cuenta: cuenta });
      if (!tot || tot.negocio_id !== yo.negocio_id) return responder({ error: "cuenta_invalida" }, 400);
      const total = Number(tot.total);
      if (!(total > 0)) return responder({ error: "cuenta_sin_cobro" }, 400);

      // Si ya tiene una factura vigente (sin nota de crédito), se devuelve esa: nunca se factura dos veces.
      const { data: previas } = await admin.from("facturas").select("*").eq("cuenta_id", cuenta).eq("ambiente", f.ambiente);
      const anuladas = new Set((previas ?? []).filter((x) => x.asociada_id).map((x) => x.asociada_id));
      const vigente = (previas ?? []).find((x) => !x.asociada_id && !anuladas.has(x.id));
      if (vigente) return responder({ factura: vigente, ya_estaba: true });

      // Cliente: consumidor final (sin datos), con DNI o con CUIT.
      const r = (p.receptor ?? {}) as Record<string, unknown>;
      const nro = String(r.nro ?? "").replace(/\D/g, "");
      let docTipo = 99, docNro = "0", condicion: number = COND.FINAL;
      if (r.tipo === "cuit") {
        if (!/^\d{11}$/.test(nro)) return responder({ error: "cuit_invalido" }, 400);
        const { data: valido } = await admin.rpc("cuit_valido", { p: nro });
        if (!valido) return responder({ error: "cuit_invalido" }, 400);
        docTipo = 80; docNro = nro;
        condicion = ([COND.RI, COND.EXENTO, COND.FINAL, COND.MONOTRIBUTO] as number[]).includes(Number(r.condicion)) ? Number(r.condicion) : COND.FINAL;
      } else if (r.tipo === "dni") {
        if (!/^\d{7,8}$/.test(nro)) return responder({ error: "dni_invalido" }, 400);
        docTipo = 96; docNro = nro;
      }
      if (docTipo === 99 && total >= TOPE_SIN_IDENTIFICAR) return responder({ error: "falta_documento" }, 400);

      const tipo = tipoFactura(f.condicion, condicion);
      const a = await acceso(admin, f);
      const e = await emitir(f, a, { tipo, total, docTipo, docNro, condicionReceptor: condicion });
      const { neto, iva } = importes(total, tipo);
      const { data: fac, error } = await admin.from("facturas").insert({
        negocio_id: f.negocio_id, cuenta_id: cuenta, ambiente: f.ambiente, tipo, punto_venta: f.punto_venta, numero: e.numero,
        fecha: fechaIso(e.fecha), total, neto, iva, doc_tipo: docTipo, doc_nro: docNro,
        receptor_nombre: String(r.nombre ?? "").trim().slice(0, 120) || null, receptor_condicion: condicion,
        cae: e.cae, cae_vence: e.vence, usuario_id: yo.id,
      }).select().single();
      if (error) { console.error("Factura emitida en ARCA pero no guardada", e, error); throw new ErrorArca("factura_no_guardada"); }
      return responder({ factura: fac });
    }

    if (accion === "anular") {
      const id = String(p.factura ?? "");
      if (!UUID.test(id)) return responder({ error: "pedido_invalido" }, 400);
      const { data: orig } = await admin.from("facturas").select("*").eq("id", id).eq("negocio_id", f.negocio_id).maybeSingle();
      if (!orig || !NOTA_CREDITO[orig.tipo]) return responder({ error: "factura_invalida" }, 400);
      if (orig.ambiente !== f.ambiente) return responder({ error: "factura_otro_ambiente" }, 400);
      const { data: ya } = await admin.from("facturas").select("id").eq("asociada_id", id).maybeSingle();
      if (ya) return responder({ error: "ya_anulada" }, 400);
      const tipo = NOTA_CREDITO[orig.tipo];
      const a = await acceso(admin, f);
      const e = await emitir(f, a, {
        tipo, total: Number(orig.total), docTipo: orig.doc_tipo, docNro: orig.doc_nro, condicionReceptor: orig.receptor_condicion,
        asociado: { tipo: orig.tipo, pv: orig.punto_venta, numero: Number(orig.numero), cuit: f.cuit, fecha: String(orig.fecha).replace(/-/g, "") },
      });
      const { data: nc, error } = await admin.from("facturas").insert({
        negocio_id: f.negocio_id, cuenta_id: orig.cuenta_id, ambiente: f.ambiente, tipo, punto_venta: f.punto_venta, numero: e.numero,
        fecha: fechaIso(e.fecha), total: orig.total, neto: orig.neto, iva: orig.iva, doc_tipo: orig.doc_tipo, doc_nro: orig.doc_nro,
        receptor_nombre: orig.receptor_nombre, receptor_condicion: orig.receptor_condicion, cae: e.cae, cae_vence: e.vence,
        asociada_id: orig.id, usuario_id: yo.id,
      }).select().single();
      if (error) { console.error("Nota de crédito emitida en ARCA pero no guardada", e, error); throw new ErrorArca("factura_no_guardada"); }
      return responder({ factura: nc });
    }

    return responder({ error: "accion_invalida" }, 400);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (!(e instanceof ErrorArca)) console.error("arca", e);
    return responder({ error: e instanceof ErrorArca ? msg : "error_interno", detalle: e instanceof ErrorArca ? undefined : msg }, e instanceof ErrorArca ? 502 : 500);
  }
});
