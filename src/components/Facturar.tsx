"use client";
// Facturar una venta ya cobrada (mostrador o mesa) con ARCA. Por defecto consumidor final, en un toque.
// El total lo calcula el servidor con los cobros de la venta: el navegador no lo puede cambiar.
import { useEffect, useState } from "react";
import Link from "next/link";
import { FileText, MessageCircle, Printer, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { usePanel } from "@/components/PanelContexto";
import { precio } from "@/lib/formato";
import { numeroWhatsapp } from "@/lib/club";
import {
  CONDICIONES_CLIENTE, imprimirFactura, llamarArca, nombreTipo, numeroComprobante, textoFactura, type Factura, type FiscalConfig,
} from "@/lib/facturacion";

type Receptor = "final" | "dni" | "cuit";

/** Botón "Facturar" + ventana. Pasá la cuenta o el pedido (mostrador) de la venta cobrada. */
export function BotonFacturar({ cuenta, pedido, telefono, className = "btn-secundario py-2.5 text-sm" }: {
  cuenta?: string; pedido?: string; telefono?: string | null; className?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setAbierto(true)}><FileText aria-hidden size={16} /> Facturar</button>
      {abierto && <VentanaFacturar cuenta={cuenta} pedido={pedido} telefono={telefono} onCerrar={() => setAbierto(false)} />}
    </>
  );
}

function VentanaFacturar({ cuenta, pedido, telefono, onCerrar }: { cuenta?: string; pedido?: string; telefono?: string | null; onCerrar: () => void }) {
  const { negocio, usuario } = usePanel();
  const [fiscal, setFiscal] = useState<FiscalConfig | null | undefined>(undefined);
  const [listo, setListo] = useState<boolean | undefined>(undefined);
  const [receptor, setReceptor] = useState<Receptor>("final");
  const [nro, setNro] = useState("");
  const [nombre, setNombre] = useState("");
  const [condicion, setCondicion] = useState(1);
  const [tel, setTel] = useState(telefono ?? "");
  const [emitiendo, setEmitiendo] = useState(false);
  const [error, setError] = useState("");
  const [factura, setFactura] = useState<Factura | null>(null);

  useEffect(() => {
    // Datos que van impresos en la factura (no hay nada secreto) y si el local ya está conectado con ARCA.
    supabase().rpc("datos_fiscales").then(({ data }) => {
      const d = data as (FiscalConfig & { listo: boolean }) | null;
      setFiscal(d);
      setListo(!!d?.listo);
    });
  }, []);

  async function emitir() {
    setError("");
    let idCuenta = cuenta;
    if (!idCuenta && pedido) {
      const { data } = await supabase().from("pedidos").select("cuenta_id").eq("id", pedido).maybeSingle();
      idCuenta = (data as { cuenta_id: string } | null)?.cuenta_id;
    }
    if (!idCuenta) return setError("No encontramos la venta.");
    setEmitiendo(true);
    const r = await llamarArca<{ factura: Factura }>({
      accion: "facturar", cuenta: idCuenta,
      receptor: { tipo: receptor, nro, nombre, condicion: receptor === "cuit" ? condicion : 5 },
    });
    setEmitiendo(false);
    if (r.error) return setError(r.error);
    setFactura(r.data!.factura);
  }

  const datosFiscales = fiscal ?? null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-tinta/40 p-4" onClick={onCerrar}>
      <div role="dialog" aria-modal aria-label="Facturar" onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm animate-entrar rounded-[32px] bg-crema p-6 text-left">
        <div className="flex items-center justify-between">
          <h2 className="font-titulo text-2xl">{factura ? nombreTipo(factura.tipo) : "Facturar"}</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="grid h-10 w-10 place-items-center rounded-full border border-borde bg-papel"><X size={18} /></button>
        </div>

        {listo === undefined && <p className="mt-4 text-sm text-suave">Cargando…</p>}

        {listo === false && (
          <div className="mt-4 space-y-3 text-sm">
            <p>Para facturar, primero hay que conectar el local con ARCA.</p>
            {usuario.rol === "duenio"
              ? <Link href="/panel/facturacion?ver=configuracion" className="btn-primario w-full">Configurar facturación</Link>
              : <p className="text-suave">Pedile al dueño que lo configure en Facturación.</p>}
          </div>
        )}

        {listo && !factura && (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Cliente">
              {([["final", "Consumidor final"], ["dni", "Con DNI"], ["cuit", "Con CUIT"]] as const).map(([id, texto]) => (
                <button key={id} type="button" aria-pressed={receptor === id} onClick={() => { setReceptor(id); setNro(""); }}
                  className={`rounded-xl border px-2 py-2 text-xs font-bold ${receptor === id ? "border-frutilla bg-frutilla text-white" : "border-borde bg-papel"}`}>{texto}</button>
              ))}
            </div>
            {receptor !== "final" && (
              <>
                <div><label className="etiqueta" htmlFor="f-nro">{receptor === "cuit" ? "CUIT del cliente" : "DNI del cliente"}</label>
                  <input id="f-nro" className="campo" inputMode="numeric" autoFocus maxLength={13} value={nro} onChange={(e) => setNro(e.target.value)} /></div>
                <div><label className="etiqueta" htmlFor="f-nom">{receptor === "cuit" ? "Razón social" : "Nombre"} (opcional)</label>
                  <input id="f-nom" className="campo" maxLength={120} value={nombre} onChange={(e) => setNombre(e.target.value)} /></div>
              </>
            )}
            {receptor === "cuit" && (
              <div><label className="etiqueta" htmlFor="f-cond">Condición del cliente</label>
                <select id="f-cond" className="campo" value={condicion} onChange={(e) => setCondicion(Number(e.target.value))}>
                  {CONDICIONES_CLIENTE.map((c) => <option key={c.id} value={c.id}>{c.texto}</option>)}
                </select></div>
            )}
            {fiscal?.ambiente === "prueba" && (
              <p className="rounded-2xl bg-papel p-3 text-xs text-suave">Estás en modo prueba: la factura sale marcada &quot;sin validez fiscal&quot;.</p>
            )}
            {error && <p role="alert" className="rounded-2xl bg-rubor p-3 text-sm text-frutilla-osc">{error}</p>}
            <button className="btn-primario w-full" disabled={emitiendo || (receptor !== "final" && !nro.trim())} onClick={emitir}>
              {emitiendo ? "Pidiendo el CAE a ARCA…" : "Emitir factura"}
            </button>
          </div>
        )}

        {factura && (
          <div className="mt-3 space-y-3 text-center">
            {factura.ambiente === "prueba" && <p className="rounded-xl bg-rubor px-3 py-1.5 text-xs font-bold text-frutilla-osc">Prueba · sin validez fiscal</p>}
            <p className="text-sm text-suave">N° {numeroComprobante(factura.punto_venta, factura.numero)}</p>
            <p className="font-titulo text-4xl">{precio(factura.total)}</p>
            <p className="text-xs text-suave">CAE {factura.cae}</p>
            <div className="grid grid-cols-2 gap-2">
              <button className="btn-secundario py-2.5 text-sm" disabled={!datosFiscales}
                onClick={() => datosFiscales && imprimirFactura(factura, datosFiscales, negocio)}><Printer aria-hidden size={16} /> Imprimir</button>
              <a className={`btn-secundario py-2.5 text-sm ${datosFiscales ? "" : "pointer-events-none opacity-50"}`} target="_blank" rel="noopener noreferrer"
                href={datosFiscales ? `https://wa.me/${tel.trim() ? numeroWhatsapp(tel) : ""}?text=${encodeURIComponent(textoFactura(factura, datosFiscales))}` : undefined}>
                <MessageCircle aria-hidden size={16} /> WhatsApp
              </a>
            </div>
            <input aria-label="WhatsApp del cliente (opcional)" className="campo text-sm" inputMode="tel" placeholder="WhatsApp del cliente (opcional)"
              value={tel} onChange={(e) => setTel(e.target.value)} />
            <button className="btn-primario w-full" onClick={onCerrar}>Listo</button>
          </div>
        )}
      </div>
    </div>
  );
}
