"use client";
// Facturación con ARCA: listado de facturas (reimprimir, nota de crédito) y, para el dueño, la conexión con ARCA paso a paso.
import { useCallback, useEffect, useState } from "react";
import { CircleCheck, Download, FileText, Printer, Upload } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { usePanel } from "@/components/PanelContexto";
import { estiloMarca } from "@/lib/color";
import { mensajeError, precio } from "@/lib/formato";
import {
  CONDICIONES, cuitConGuiones, esNotaCredito, imprimirFactura, llamarArca, nombreTipo, numeroComprobante,
  type AmbienteArca, type Condicion, type Factura, type FiscalConfig,
} from "@/lib/facturacion";

const hoyAR = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());

export default function Facturacion() {
  const { negocio, usuario } = usePanel();
  const esDuenio = usuario.rol === "duenio";
  const [pestana, setPestana] = useState<"facturas" | "configuracion">("facturas");
  useEffect(() => {
    if (esDuenio && new URLSearchParams(window.location.search).get("ver") === "configuracion") setPestana("configuracion");
  }, [esDuenio]);
  const [fiscal, setFiscal] = useState<(FiscalConfig & { listo?: boolean }) | null | undefined>(undefined);

  const cargarFiscal = useCallback(async () => {
    const sb = supabase();
    if (esDuenio) {
      const { data } = await sb.from("fiscal_config").select("*").maybeSingle();
      setFiscal((data as FiscalConfig | null) ?? null);
    } else {
      const { data } = await sb.rpc("datos_fiscales");
      setFiscal((data as FiscalConfig | null) ?? null);
    }
  }, [esDuenio]);
  useEffect(() => { cargarFiscal(); }, [cargarFiscal]);

  const conectado = !!fiscal && (esDuenio ? !!fiscal.certificado : !!fiscal.listo);
  useEffect(() => { if (fiscal === null && esDuenio) setPestana("configuracion"); }, [fiscal, esDuenio]);

  return (
    <div className="space-y-4" style={estiloMarca(negocio.color)}>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-titulo text-3xl">Facturación</h1>
        {fiscal !== undefined && (
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${conectado ? "bg-frutilla/15 text-frutilla-osc" : "bg-borde text-suave"}`}>
            {!conectado ? "Sin conectar con ARCA" : fiscal?.ambiente === "prueba" ? "Conectado · modo prueba" : "Conectado con ARCA"}
          </span>
        )}
        {esDuenio && (
          <div role="tablist" className="ml-auto flex gap-1 rounded-full border border-borde bg-papel p-1 text-sm font-bold">
            {(["facturas", "configuracion"] as const).map((p) => (
              <button key={p} role="tab" aria-selected={pestana === p} onClick={() => setPestana(p)}
                className={`rounded-full px-4 py-1.5 ${pestana === p ? "bg-frutilla text-white" : "text-suave"}`}>
                {p === "facturas" ? "Facturas" : "Conexión con ARCA"}
              </button>
            ))}
          </div>
        )}
      </div>
      {fiscal === undefined ? <p className="tarjeta p-6 text-center text-suave">Cargando…</p>
        : pestana === "configuracion" && esDuenio ? <Configuracion fiscal={fiscal} onCambio={cargarFiscal} />
        : <Listado fiscal={fiscal} />}
    </div>
  );
}

// ───────── Listado ─────────
function Listado({ fiscal }: { fiscal: FiscalConfig | null }) {
  const { negocio, usuario } = usePanel();
  const [mes, setMes] = useState(hoyAR().slice(0, 7));
  const [facturas, setFacturas] = useState<Factura[]>([]);
  const [error, setError] = useState("");
  const [anulando, setAnulando] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const [a, m] = mes.split("-").map(Number);
    const hasta = `${m === 12 ? a + 1 : a}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01`;
    const { data, error } = await supabase().from("facturas").select("*")
      .gte("fecha", `${mes}-01`).lt("fecha", hasta).order("creado_at", { ascending: false });
    if (error) setError(mensajeError(error));
    setFacturas((data ?? []) as Factura[]);
  }, [mes]);
  useEffect(() => { cargar(); }, [cargar]);

  const anuladas = new Set(facturas.filter((f) => f.asociada_id).map((f) => f.asociada_id));
  const visibles = facturas.filter((f) => !fiscal || f.ambiente === fiscal.ambiente);
  const total = visibles.reduce((s, f) => s + (esNotaCredito(f.tipo) ? -1 : 1) * Number(f.total), 0);

  async function anular(f: Factura) {
    if (!confirm(`¿Anular la ${nombreTipo(f.tipo)} ${numeroComprobante(f.punto_venta, f.numero)} por ${precio(f.total)}? Se hace una nota de crédito en ARCA.`)) return;
    setError(""); setAnulando(f.id);
    const r = await llamarArca({ accion: "anular", factura: f.id });
    setAnulando(null);
    if (r.error) return setError(r.error);
    cargar();
  }

  return (
    <div className="space-y-3">
      <div className="tarjeta flex flex-wrap items-center gap-3 p-4">
        <label className="etiqueta m-0" htmlFor="f-mes">Mes</label>
        <input id="f-mes" type="month" className="campo w-auto py-2" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} />
        <p className="ml-auto text-sm text-suave">{visibles.length} comprobantes · <b className="text-tinta">{precio(total)}</b> facturado</p>
      </div>
      {fiscal?.ambiente === "prueba" && <p className="rounded-2xl bg-papel p-3 text-sm text-suave">Estás en modo prueba: estas facturas no tienen validez fiscal.</p>}
      {error && <p role="alert" className="rounded-2xl bg-rubor p-3 text-sm text-frutilla-osc">{error}</p>}
      {visibles.length === 0 ? (
        <div className="tarjeta p-6 text-center text-suave">
          <FileText className="mx-auto mb-2" aria-hidden />
          <p>No hay facturas este mes.</p>
          <p className="mt-1 text-sm">Se factura desde el Mostrador o al cobrar una mesa, con el botón &quot;Facturar&quot;.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {visibles.map((f) => {
            const nc = esNotaCredito(f.tipo);
            return (
              <li key={f.id} className={`tarjeta flex flex-wrap items-center gap-3 p-4 ${anuladas.has(f.id) ? "opacity-60" : ""}`}>
                <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border-2 font-titulo text-xl ${nc ? "border-borde text-suave" : "border-frutilla text-frutilla-osc"}`}>
                  {nombreTipo(f.tipo).slice(-1)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-extrabold">{nombreTipo(f.tipo)} {numeroComprobante(f.punto_venta, f.numero)}
                    {anuladas.has(f.id) && <span className="ml-2 rounded-full bg-borde px-2 py-0.5 align-middle text-[11px] font-bold text-suave">Anulada</span>}</p>
                  <p className="truncate text-sm text-suave">
                    {new Date(f.creado_at).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                    {" · "}{f.doc_tipo === 99 ? "Consumidor final" : `${f.doc_tipo === 80 ? "CUIT " + cuitConGuiones(f.doc_nro) : "DNI " + f.doc_nro}`}
                    {f.receptor_nombre ? ` · ${f.receptor_nombre}` : ""} · CAE {f.cae}
                  </p>
                </div>
                <p className={`font-titulo text-xl ${nc ? "text-suave" : ""}`}>{nc ? "-" : ""}{precio(f.total)}</p>
                <div className="flex gap-1.5">
                  {fiscal && (
                    <button aria-label={`Imprimir ${nombreTipo(f.tipo)} ${f.numero}`} className="grid h-9 w-9 place-items-center rounded-full border border-borde bg-papel"
                      onClick={() => imprimirFactura(f, fiscal, negocio)}><Printer size={15} /></button>
                  )}
                  {usuario.rol === "duenio" && !nc && !anuladas.has(f.id) && (
                    <button className="rounded-full border border-borde bg-papel px-3 py-1.5 text-sm font-bold" disabled={anulando === f.id} onClick={() => anular(f)}>
                      {anulando === f.id ? "Anulando…" : "Anular"}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ───────── Conexión con ARCA (dueño) ─────────
function Configuracion({ fiscal, onCambio }: { fiscal: FiscalConfig | null; onCambio: () => void }) {
  const [d, setD] = useState({
    cuit: fiscal?.cuit ?? "", razon_social: fiscal?.razon_social ?? "", condicion: (fiscal?.condicion ?? "monotributo") as Condicion,
    punto_venta: fiscal?.punto_venta ?? 1, domicilio: fiscal?.domicilio ?? "", iibb: fiscal?.iibb ?? "",
    inicio: fiscal?.inicio_actividades ?? "", ambiente: (fiscal?.ambiente ?? "prueba") as AmbienteArca,
  });
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [ocupado, setOcupado] = useState("");
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD({ ...d, [k]: v });

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (fiscal && (fiscal.cuit !== d.cuit.replace(/\D/g, "") || fiscal.ambiente !== d.ambiente) && fiscal.certificado
      && !confirm("Cambiaste el CUIT o el modo. El certificado actual deja de servir y vas a tener que subir uno nuevo. ¿Seguimos?")) return;
    setMsg({}); setOcupado("datos");
    const { error } = await supabase().rpc("guardar_datos_fiscales", {
      p_cuit: d.cuit, p_razon_social: d.razon_social, p_condicion: d.condicion, p_punto_venta: Number(d.punto_venta),
      p_domicilio: d.domicilio, p_iibb: d.iibb, p_inicio: d.inicio || null, p_ambiente: d.ambiente,
    });
    setOcupado("");
    if (error) return setMsg({ error: error.message.includes("cuit_invalido") ? "El CUIT no es válido. Revisá los 11 números." : mensajeError(error) });
    setMsg({ ok: "Datos guardados." });
    onCambio();
  }

  async function generar() {
    if (fiscal?.certificado && !confirm("Ya tenés un certificado. Si generás un pedido nuevo, vas a tener que subir otro certificado. ¿Seguimos?")) return;
    setMsg({}); setOcupado("csr");
    const r = await llamarArca<{ csr: string }>({ accion: "generar_clave" });
    setOcupado("");
    if (r.error) return setMsg({ error: r.error });
    descargar(r.data!.csr);
    onCambio();
  }
  function descargar(csr: string) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csr], { type: "application/pkcs10" }));
    a.download = "mesamatch.csr";
    a.click();
  }

  async function subir(archivo: File | undefined) {
    if (!archivo) return;
    setMsg({}); setOcupado("crt");
    const texto = await archivo.text();
    const r = await llamarArca<{ vence: string }>({ accion: "guardar_certificado", certificado: texto });
    setOcupado("");
    if (r.error) return setMsg({ error: r.error });
    setMsg({ ok: "Certificado guardado. Ahora probá la conexión." });
    onCambio();
  }

  async function probar() {
    setMsg({}); setOcupado("probar");
    const r = await llamarArca<{ ultimo: number }>({ accion: "probar" });
    setOcupado("");
    if (r.error) return setMsg({ error: r.error });
    setMsg({ ok: `¡Conectado con ARCA! Tu última factura en ese punto de venta es la N° ${r.data!.ultimo}.` });
    onCambio();
  }

  const prueba = d.ambiente === "prueba";
  const paso = !fiscal ? 1 : !fiscal.csr ? 2 : !fiscal.certificado ? 3 : 4;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        {/* 1. Datos fiscales */}
        <form onSubmit={guardar} className="tarjeta space-y-3 p-5">
          <Titulo n={1} hecho={!!fiscal}>Datos fiscales del local</Titulo>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="etiqueta" htmlFor="c-cuit">CUIT</label>
              <input id="c-cuit" className="campo" inputMode="numeric" required maxLength={13} placeholder="20-12345678-9" value={d.cuit} onChange={(e) => set("cuit", e.target.value)} /></div>
            <div><label className="etiqueta" htmlFor="c-rs">Razón social (como figura en ARCA)</label>
              <input id="c-rs" className="campo" required maxLength={120} value={d.razon_social} onChange={(e) => set("razon_social", e.target.value)} /></div>
            <div><label className="etiqueta" htmlFor="c-cond">Condición</label>
              <select id="c-cond" className="campo" value={d.condicion} onChange={(e) => set("condicion", e.target.value as Condicion)}>
                {CONDICIONES.map((c) => <option key={c.id} value={c.id}>{c.texto}</option>)}
              </select></div>
            <div><label className="etiqueta" htmlFor="c-pv">Punto de venta (web service)</label>
              <input id="c-pv" type="number" min={1} max={99998} className="campo" required value={d.punto_venta} onChange={(e) => set("punto_venta", Number(e.target.value))} /></div>
            <div className="sm:col-span-2"><label className="etiqueta" htmlFor="c-dom">Domicilio comercial</label>
              <input id="c-dom" className="campo" maxLength={200} value={d.domicilio} onChange={(e) => set("domicilio", e.target.value)} /></div>
            <div><label className="etiqueta" htmlFor="c-iibb">Ingresos Brutos (opcional)</label>
              <input id="c-iibb" className="campo" maxLength={30} value={d.iibb} onChange={(e) => set("iibb", e.target.value)} /></div>
            <div><label className="etiqueta" htmlFor="c-ini">Inicio de actividades (opcional)</label>
              <input id="c-ini" type="date" className="campo" value={d.inicio} onChange={(e) => set("inicio", e.target.value)} /></div>
          </div>
          <fieldset>
            <legend className="etiqueta">Modo</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {([["prueba", "Prueba", "Para probar sin emitir facturas reales."], ["produccion", "Facturas reales", "Ya probaste y querés facturar de verdad."]] as const).map(([id, t, s]) => (
                <label key={id} className={`cursor-pointer rounded-2xl border-2 p-3 ${d.ambiente === id ? "border-frutilla bg-frutilla/10" : "border-borde bg-papel"}`}>
                  <input type="radio" name="ambiente" className="sr-only" checked={d.ambiente === id} onChange={() => set("ambiente", id)} />
                  <span className="block font-extrabold">{t}</span><span className="text-sm text-suave">{s}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <button className="btn-primario" disabled={ocupado === "datos"}>{ocupado === "datos" ? "Guardando…" : "Guardar datos"}</button>
        </form>

        {/* 2 y 3. Certificado */}
        <section className={`tarjeta space-y-3 p-5 ${paso < 2 ? "opacity-60" : ""}`}>
          <Titulo n={2} hecho={!!fiscal?.csr}>Pedido de certificado</Titulo>
          <p className="text-sm text-suave">Mesa Match crea una clave secreta para tu local (queda guardada cifrada, nadie la ve) y te da un archivo para subir a ARCA.</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-secundario" disabled={paso < 2 || ocupado === "csr"} onClick={generar}>
              <Download size={16} aria-hidden /> {ocupado === "csr" ? "Generando…" : fiscal?.csr ? "Generar uno nuevo" : "Generar y bajar mesamatch.csr"}
            </button>
            {fiscal?.csr && <button className="text-sm font-bold text-frutilla-osc underline" onClick={() => descargar(fiscal.csr!)}>Volver a bajar el archivo</button>}
          </div>
        </section>

        <section className={`tarjeta space-y-3 p-5 ${paso < 3 ? "opacity-60" : ""}`}>
          <Titulo n={3} hecho={!!fiscal?.certificado}>Certificado de ARCA</Titulo>
          <p className="text-sm text-suave">Subí el archivo .crt que te dio ARCA (seguí la guía de la derecha).</p>
          {fiscal?.certificado_vence && <p className="text-sm">Certificado cargado · vence el {new Date(fiscal.certificado_vence).toLocaleDateString("es-AR")}</p>}
          <label className={`btn-secundario inline-flex cursor-pointer ${paso < 3 ? "pointer-events-none" : ""}`}>
            <Upload size={16} aria-hidden /> {ocupado === "crt" ? "Revisando…" : "Subir certificado (.crt)"}
            <input type="file" accept=".crt,.pem,.cer,.txt" className="sr-only" disabled={paso < 3} onChange={(e) => subir(e.target.files?.[0])} />
          </label>
        </section>

        <section className={`tarjeta space-y-3 p-5 ${paso < 4 ? "opacity-60" : ""}`}>
          <Titulo n={4} hecho={!!fiscal?.conectado_at}>Probar la conexión</Titulo>
          <button className="btn-primario" disabled={paso < 4 || ocupado === "probar"} onClick={probar}>{ocupado === "probar" ? "Conectando con ARCA…" : "Probar conexión"}</button>
          {fiscal?.conectado_at && <p className="text-sm text-suave">Última prueba correcta: {new Date(fiscal.conectado_at).toLocaleString("es-AR")}</p>}
        </section>

        {msg.error && <p role="alert" className="rounded-2xl bg-rubor p-3 text-sm text-frutilla-osc">{msg.error}</p>}
        {msg.ok && <p role="status" className="flex items-center gap-2 rounded-2xl bg-menta/15 p-3 text-sm font-bold text-menta"><CircleCheck size={16} aria-hidden /> {msg.ok}</p>}
      </div>

      {/* Guía */}
      <aside className="tarjeta h-fit p-5 text-sm">
        <h2 className="font-extrabold">Cómo sacar el certificado en ARCA</h2>
        <p className="mt-1 text-suave">Se hace una sola vez. Necesitás clave fiscal nivel 3.</p>
        {prueba ? (
          <ol className="mt-3 list-decimal space-y-2 pl-5">
            <li>Entrá a <b>arca.gob.ar</b> con tu CUIT y clave fiscal.</li>
            <li>En <b>Administrador de Relaciones de Clave Fiscal</b>, adherí el servicio <b>“WSASS - Autogestión Certificados Homologación”</b>.</li>
            <li>Abrí <b>WSASS</b> › <b>Nuevo certificado</b>. Como nombre poné <b>mesamatch</b> y pegá el contenido del archivo <b>mesamatch.csr</b> (abrilo con el Bloc de notas).</li>
            <li>Copiá el certificado que te muestra, pegalo en el Bloc de notas y guardalo como <b>mesamatch.crt</b>. Subilo en el paso 3.</li>
            <li>En WSASS › <b>Crear autorización a servicio</b>: elegí el certificado <b>mesamatch</b> y el servicio <b>wsfe</b>.</li>
            <li>En modo prueba cualquier punto de venta sirve (por ejemplo 1).</li>
          </ol>
        ) : (
          <ol className="mt-3 list-decimal space-y-2 pl-5">
            <li>Entrá a <b>arca.gob.ar</b> con tu CUIT y clave fiscal.</li>
            <li>Abrí <b>Administración de Certificados Digitales</b> (si no aparece, adherilo en el Administrador de Relaciones).</li>
            <li><b>Agregar alias</b>: poné <b>mesamatch</b>, subí el archivo <b>mesamatch.csr</b> y descargá el certificado (.crt). Subilo en el paso 3.</li>
            <li>En <b>Administrador de Relaciones de Clave Fiscal</b> › <b>Nueva relación</b> › ARCA › WebServices › <b>Facturación Electrónica</b>. En “Representante” elegí el certificado <b>mesamatch</b> y confirmá.</li>
            <li>En <b>Puntos de venta</b> (ABM de puntos de venta) creá uno para <b>Web Services</b> {fiscalTexto(d.condicion)}. Ese número va en “Punto de venta”.</li>
          </ol>
        )}
        <p className="mt-3 text-suave">¿Te trabás? Escribinos y lo hacemos con vos.</p>
      </aside>
    </div>
  );
}

const fiscalTexto = (c: Condicion) => (c === "monotributo" ? "(“Factura Electrónica - Monotributo - Web Services”)" : "(“RECE para aplicativo y web services”)");

function Titulo({ n, hecho, children }: { n: number; hecho: boolean; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 font-extrabold">
      <span className={`grid h-7 w-7 place-items-center rounded-full text-sm ${hecho ? "bg-frutilla text-white" : "bg-borde text-suave"}`}>{hecho ? "✓" : n}</span>
      {children}
    </h2>
  );
}
