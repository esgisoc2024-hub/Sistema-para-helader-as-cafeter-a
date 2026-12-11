"use client";
// Carta → "Subir precios": a una categoría o a toda la carta, por % o por monto fijo, con redondeo y vista previa.
import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { mensajeError, precio } from "@/lib/formato";
import { REDONDEOS, precioAjustado } from "@/lib/planilla";
import type { Categoria, Producto } from "@/lib/tipos";

export function AjustarPrecios({ categorias, productos, onCerrar, onListo }: {
  categorias: Categoria[]; productos: Producto[]; onCerrar: () => void; onListo: (resumen: string) => void;
}) {
  const [categoria, setCategoria] = useState("");
  const [modo, setModo] = useState<"porcentaje" | "monto">("porcentaje");
  const [valor, setValor] = useState("10");
  const [bajar, setBajar] = useState(false);
  const [redondeo, setRedondeo] = useState(100);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  const n = Number(valor.replace(",", "."));
  const v = bajar ? -n : n;
  const valido = n > 0 && (modo === "monto" || (v >= -50 && v <= 300));
  const alcance = productos.filter((p) => (!categoria || p.categoria_id === categoria) && Number(p.precio) > 0);
  const vista = useMemo(() => alcance.map((p) => ({ p, nuevo: valido ? precioAjustado(Number(p.precio), modo, v, redondeo) : Number(p.precio) })),
    [alcance, valido, modo, v, redondeo]);
  const nombreCat = (id: string) => categorias.find((c) => c.id === id)?.nombre ?? "";

  async function aplicar() {
    const donde = categoria ? `“${nombreCat(categoria)}”` : "toda la carta";
    if (!confirm(`¿${bajar ? "Bajar" : "Subir"} ${modo === "porcentaje" ? `${n}%` : precio(n)} los precios de ${donde} (${alcance.length} productos)?`)) return;
    setGuardando(true); setError("");
    const { data, error } = await supabase().rpc("ajustar_precios", { p_categoria: categoria || null, p_modo: modo, p_valor: v, p_redondeo: redondeo });
    setGuardando(false);
    if (error) return setError(mensajeError(error));
    onListo(`Listo: ${(data as { productos: number }).productos} precios actualizados.`);
  }

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-tinta/30 p-4" onClick={onCerrar}>
      <div role="dialog" aria-labelledby="aj-titulo" onClick={(e) => e.stopPropagation()}
        className="tarjeta flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden bg-crema">
        <div className="flex items-start gap-3 border-b border-borde p-5">
          <div className="flex-1">
            <h2 id="aj-titulo" className="font-titulo text-xl">Cambiar precios en bloque</h2>
            <p className="mt-1 text-sm text-suave">Los cambios quedan en el historial de precios.</p>
          </div>
          <button aria-label="Cerrar" onClick={onCerrar} className="grid h-8 w-8 place-items-center rounded-lg text-suave"><X size={18} /></button>
        </div>

        <div className="overflow-y-auto p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="etiqueta" htmlFor="aj-cat">A qué productos</label>
              <select id="aj-cat" className="campo" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                <option value="">Toda la carta</option>
                {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </div>
            <div>
              <span className="etiqueta">Subir o bajar</span>
              <div className="grid grid-cols-2 gap-1 rounded-2xl border border-borde bg-papel p-1 text-sm font-bold" role="radiogroup">
                {[false, true].map((b) => (
                  <button key={String(b)} type="button" role="radio" aria-checked={bajar === b} onClick={() => setBajar(b)}
                    className={`rounded-xl py-2 ${bajar === b ? "bg-frutilla text-white" : "text-suave"}`}>{b ? "Bajar" : "Subir"}</button>
                ))}
              </div>
            </div>
            <div>
              <label className="etiqueta" htmlFor="aj-valor">Cuánto</label>
              <div className="flex gap-2">
                <input id="aj-valor" inputMode="decimal" className="campo" value={valor} onChange={(e) => setValor(e.target.value)} />
                <select aria-label="Porcentaje o monto" className="campo w-28" value={modo} onChange={(e) => setModo(e.target.value as "porcentaje" | "monto")}>
                  <option value="porcentaje">%</option>
                  <option value="monto">$</option>
                </select>
              </div>
            </div>
            <div>
              <label className="etiqueta" htmlFor="aj-red">Redondear hacia arriba a</label>
              <select id="aj-red" className="campo" value={redondeo} onChange={(e) => setRedondeo(Number(e.target.value))}>
                {REDONDEOS.map((r) => <option key={r} value={r}>{r === 1 ? "Sin redondeo" : `$${r.toLocaleString("es-AR")}`}</option>)}
              </select>
            </div>
          </div>
          {!valido && valor && <p className="mt-2 text-sm text-frutilla-osc">{modo === "porcentaje" ? "Poné un porcentaje entre 1 y 300 (para bajar, hasta 50)." : "Poné un monto mayor a 0."}</p>}

          <p className="mt-5 text-sm font-bold">Vista previa · {alcance.length} productos</p>
          <ul className="mt-2 divide-y divide-borde rounded-2xl border border-borde bg-papel text-sm">
            {vista.slice(0, 60).map(({ p, nuevo }) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-2">
                <span className="min-w-0 flex-1 truncate">{p.nombre}{!categoria && <span className="text-suave"> · {nombreCat(p.categoria_id)}</span>}</span>
                <span className="tabular-nums text-suave line-through">{precio(Number(p.precio))}</span>
                <span className="w-24 text-right font-bold tabular-nums">{precio(nuevo)}</span>
              </li>
            ))}
            {alcance.length === 0 && <li className="px-4 py-3 text-suave">No hay productos con precio en esta categoría.</li>}
          </ul>
          {alcance.length > 60 && <p className="mt-1 text-xs text-suave">Y {alcance.length - 60} más.</p>}
          {error && <p role="alert" className="mt-3 text-sm text-frutilla-osc">{error}</p>}
        </div>

        <div className="flex gap-2 border-t border-borde p-4">
          <button className="btn-secundario ml-auto" onClick={onCerrar}>Cancelar</button>
          <button className="btn-primario" disabled={!valido || !alcance.length || guardando} onClick={aplicar}>
            {guardando ? "Aplicando…" : `Aplicar a ${alcance.length} productos`}
          </button>
        </div>
      </div>
    </div>
  );
}
