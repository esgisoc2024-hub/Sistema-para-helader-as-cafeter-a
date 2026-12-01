"use client";
// /admin → Cobros: los datos con los que los dueños le pagan el plan a Mesa Match a mano.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { mensajeError } from "@/lib/formato";
import { COBRO_VACIO, type DatosCobro } from "@/lib/cobro";

export function CobrosAdmin() {
  const [d, setD] = useState<DatosCobro | null>(null);
  const [mensaje, setMensaje] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    supabase().rpc("admin_datos_cobro").then(({ data, error }) => {
      if (error) { setMensaje("Todavía no está la tabla de cobros en la base. Hay que aplicar la migración."); setD(COBRO_VACIO); return; }
      setD({ ...COBRO_VACIO, ...(data as DatosCobro) });
    });
  }, []);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!d) return;
    setGuardando(true); setMensaje("");
    const { error } = await supabase().rpc("admin_guardar_datos_cobro", { p: d });
    setGuardando(false);
    if (error) {
      const m = mensajeError(error);
      return setMensaje(/check|violates/i.test(error.message)
        ? "Revisá los números: el CBU y el CVU tienen 22 dígitos, el CUIT 11 y el WhatsApp con código de país (ej. 5491112345678)."
        : m);
    }
    const { data } = await supabase().rpc("admin_datos_cobro");
    if (data) setD({ ...COBRO_VACIO, ...(data as DatosCobro) });
    setMensaje("Guardado. Los dueños ya lo ven en “Mi plan”.");
  }

  if (!d) return <p className="text-suave">Cargando…</p>;
  const campo = (k: keyof DatosCobro, titulo: string, ayuda?: string, modo: "text" | "numeric" = "text") => (
    <label className="block">
      <span className="etiqueta">{titulo}</span>
      <input className="campo" inputMode={modo} value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} />
      {ayuda && <span className="mt-1 block text-xs text-suave">{ayuda}</span>}
    </label>
  );

  return (
    <form onSubmit={guardar} className="max-w-3xl">
      <h1 className="font-titulo text-3xl">Cobros</h1>
      <p className="mt-1 text-suave">
        Tus datos para que los dueños te paguen el plan a mano. Les aparecen en “Mi plan”, junto al débito automático,
        con botones para copiarlos y para mandarte el comprobante. Cuando te llegue el pago, anotalo en la ficha del local.
      </p>

      <section className="tarjeta mt-5 grid gap-3 p-5 sm:grid-cols-2">
        <h2 className="text-lg font-extrabold sm:col-span-2">Mercado Pago</h2>
        {campo("mp_alias", "Alias")}
        {campo("mp_cvu", "CVU", "22 números.", "numeric")}
        <div className="sm:col-span-2">{campo("mp_titular", "A nombre de")}</div>
      </section>

      <section className="tarjeta mt-4 grid gap-3 p-5 sm:grid-cols-2">
        <h2 className="text-lg font-extrabold sm:col-span-2">Transferencia bancaria</h2>
        {campo("banco_nombre", "Banco")}
        {campo("banco_titular", "Titular de la cuenta")}
        {campo("banco_cbu", "CBU", "22 números.", "numeric")}
        {campo("banco_alias", "Alias")}
        {campo("banco_cuit", "CUIT", "11 números, con o sin guiones.", "numeric")}
      </section>

      <section className="tarjeta mt-4 grid gap-3 p-5">
        <h2 className="text-lg font-extrabold">Comprobante</h2>
        {campo("comprobante_whatsapp", "WhatsApp para recibir comprobantes", "Con código de país, sin el +. Ej.: 5491112345678.", "numeric")}
        <label className="block">
          <span className="etiqueta">Aclaración (opcional)</span>
          <textarea className="campo min-h-20" maxLength={500} value={d.nota} onChange={(e) => setD({ ...d, nota: e.target.value })}
            placeholder="Ej.: Pagá antes del día 10 de cada mes." />
        </label>
      </section>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button className="btn-primario" disabled={guardando}>{guardando ? "Guardando…" : "Guardar datos de cobro"}</button>
        {mensaje && <span role="status" className="text-sm text-suave">{mensaje}</span>}
      </div>
      <p className="mt-3 text-xs text-suave">Dejá vacío lo que no uses: si no cargás nada, el dueño solo ve el débito automático.</p>
    </form>
  );
}
