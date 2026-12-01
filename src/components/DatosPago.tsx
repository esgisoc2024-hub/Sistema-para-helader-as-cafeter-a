"use client";
// "Mi plan": datos para pagarle el plan a Mesa Match por alias/CVU de Mercado Pago o por transferencia,
// con botones para copiar y para mandar el comprobante por WhatsApp.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { precio } from "@/lib/formato";
import { cuitLindo, hayBanco, hayMp, type DatosCobro } from "@/lib/cobro";

export function DatosPago({ negocio, plan, monto }: { negocio: string; plan: string; monto: number }) {
  const [d, setD] = useState<DatosCobro | null>(null);
  useEffect(() => { supabase().rpc("datos_cobro").then(({ data }) => data && setD(data as DatosCobro)); }, []);
  if (!d || (!hayMp(d) && !hayBanco(d))) return null;

  const mensaje = `Hola! Te mando el comprobante del plan ${plan} de Mesa Match (${precio(monto)}) del local ${negocio}.`;
  return (
    <section className="tarjeta mt-4 p-5" aria-labelledby="pago-manual">
      <h2 id="pago-manual" className="text-lg font-extrabold">Pagar por transferencia o Mercado Pago</h2>
      <p className="mt-1 text-sm text-suave">
        Si preferís no usar el débito automático, transferí {precio(monto)} por mes a estos datos y mandá el comprobante.
        Te activamos el plan apenas lo veamos.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {hayMp(d) && (
          <div className="rounded-2xl border border-borde p-4">
            <p className="font-extrabold">Mercado Pago</p>
            {d.mp_alias && <Dato titulo="Alias" valor={d.mp_alias} />}
            {d.mp_cvu && <Dato titulo="CVU" valor={d.mp_cvu} />}
            {d.mp_titular && <Dato titulo="A nombre de" valor={d.mp_titular} copiable={false} />}
          </div>
        )}
        {hayBanco(d) && (
          <div className="rounded-2xl border border-borde p-4">
            <p className="font-extrabold">Transferencia bancaria{d.banco_nombre && <span className="font-normal text-suave"> · {d.banco_nombre}</span>}</p>
            {d.banco_alias && <Dato titulo="Alias" valor={d.banco_alias} />}
            {d.banco_cbu && <Dato titulo="CBU" valor={d.banco_cbu} />}
            {d.banco_titular && <Dato titulo="Titular" valor={d.banco_titular} copiable={false} />}
            {d.banco_cuit && <Dato titulo="CUIT" valor={cuitLindo(d.banco_cuit)} />}
          </div>
        )}
      </div>
      {d.nota && <p className="mt-3 text-sm text-suave">{d.nota}</p>}
      {d.comprobante_whatsapp && (
        <a className="btn-secundario mt-4 inline-flex" target="_blank" rel="noreferrer"
          href={`https://wa.me/${d.comprobante_whatsapp}?text=${encodeURIComponent(mensaje)}`}>
          Mandar el comprobante por WhatsApp
        </a>
      )}
    </section>
  );
}

function Dato({ titulo, valor, copiable = true }: { titulo: string; valor: string; copiable?: boolean }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="mt-2 flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-suave">{titulo}</p>
        <p className="break-all font-mono text-sm font-bold">{valor}</p>
      </div>
      {copiable && (
        <button type="button" className="shrink-0 rounded-full border border-borde px-3 py-1 text-xs font-bold"
          onClick={async () => { try { await navigator.clipboard.writeText(valor); setCopiado(true); setTimeout(() => setCopiado(false), 1500); } catch {} }}>
          {copiado ? "Copiado" : "Copiar"}
        </button>
      )}
    </div>
  );
}
