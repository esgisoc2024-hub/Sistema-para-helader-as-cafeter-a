"use client";
// Tiempos y estaciones (plan PRO): cada categoría va a Cocina o Barra y tiene su tiempo de preparación;
// un producto puede tener su propio tiempo. Se guarda al cambiar cada valor.
import { useCallback, useEffect, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { mensajeError } from "@/lib/formato";
import { DEMORA_FIJA, ESTACIONES } from "@/lib/cocina";
import type { Categoria, Estacion, Producto } from "@/lib/tipos";

type Cat = Required<Pick<Categoria, "id" | "nombre" | "orden">> & { estacion: Estacion; minutos: number | null };
type Prod = Pick<Producto, "id" | "nombre" | "categoria_id"> & { minutos: number | null };

const aMinutos = (v: string) => { const n = Math.round(Number(v)); return v.trim() === "" || !n ? null : Math.min(240, Math.max(1, n)); };

export function TiemposYEstaciones({ onCerrar }: { onCerrar: () => void }) {
  const [cats, setCats] = useState<Cat[] | null>(null);
  const [prods, setProds] = useState<Prod[]>([]);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [guardado, setGuardado] = useState("");

  const cargar = useCallback(async () => {
    const sb = supabase();
    const [c, p] = await Promise.all([
      sb.from("categorias").select("id,nombre,orden,estacion,minutos").order("orden"),
      sb.from("productos").select("id,nombre,categoria_id,minutos").order("orden"),
    ]);
    if (c.error) return setError(mensajeError(c.error));
    setCats((c.data ?? []) as Cat[]);
    setProds((p.data ?? []) as Prod[]);
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  async function guardarCat(c: Cat, cambios: Partial<Pick<Cat, "estacion" | "minutos">>) {
    setError(""); setGuardado("");
    setCats((l) => l?.map((x) => (x.id === c.id ? { ...x, ...cambios } : x)) ?? null);
    const { error } = await supabase().from("categorias").update(cambios).eq("id", c.id);
    if (error) { setError(mensajeError(error)); cargar(); } else setGuardado(`Guardado: ${c.nombre}.`);
  }
  async function guardarProd(p: Prod, minutos: number | null) {
    if (minutos === p.minutos) return;
    setError(""); setGuardado("");
    setProds((l) => l.map((x) => (x.id === p.id ? { ...x, minutos } : x)));
    const { error } = await supabase().from("productos").update({ minutos }).eq("id", p.id);
    if (error) { setError(mensajeError(error)); cargar(); } else setGuardado(`Guardado: ${p.nombre}.`);
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-tinta/30" onClick={onCerrar}>
      <aside role="dialog" aria-label="Tiempos y estaciones" onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-lg flex-col overflow-y-auto bg-crema p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-titulo text-2xl">Tiempos y estaciones</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="grid h-10 w-10 place-items-center rounded-full border border-borde bg-papel"><X size={18} /></button>
        </div>
        <p className="mt-2 text-sm text-suave">
          Elegí dónde se prepara cada categoría y cuántos minutos debería tardar. Si no ponés tiempo, se usan {DEMORA_FIJA} minutos.
          El pedido toma el tiempo del producto que más tarda.
        </p>
        {error && <p role="alert" className="mt-3 rounded-2xl bg-rubor p-3 text-sm text-frutilla-osc">{error}</p>}
        {guardado && <p role="status" className="mt-3 text-sm font-bold text-menta">{guardado}</p>}
        {!cats ? <p className="mt-4 text-suave">Cargando…</p> : (
          <ul className="mt-4 space-y-3">
            {cats.map((c) => {
              const suyos = prods.filter((p) => p.categoria_id === c.id);
              return (
                <li key={c.id} className="rounded-2xl bg-papel p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 flex-1 font-extrabold">{c.nombre}</p>
                    <div className="flex gap-1 rounded-full border border-borde p-0.5 text-sm font-bold" role="group" aria-label={`Estación de ${c.nombre}`}>
                      {ESTACIONES.map((e) => (
                        <button key={e.id} aria-pressed={c.estacion === e.id} onClick={() => c.estacion !== e.id && guardarCat(c, { estacion: e.id })}
                          className={`rounded-full px-3 py-1 ${c.estacion === e.id ? "bg-frutilla text-white" : ""}`}>{e.texto}</button>
                      ))}
                    </div>
                    <label className="flex items-center gap-1.5 text-sm">
                      <input aria-label={`Minutos de ${c.nombre}`} type="number" min={1} max={240} inputMode="numeric" placeholder={String(DEMORA_FIJA)}
                        defaultValue={c.minutos ?? ""} onBlur={(e) => { const m = aMinutos(e.target.value); if (m !== c.minutos) guardarCat(c, { minutos: m }); }}
                        className="w-16 rounded-xl border border-borde bg-papel px-2 py-1.5 text-right font-bold" /> min
                    </label>
                  </div>
                  {suyos.length > 0 && (
                    <button onClick={() => setAbierta(abierta === c.id ? null : c.id)} className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-suave">
                      <ChevronDown size={14} className={abierta === c.id ? "rotate-180" : ""} /> Tiempo distinto para un producto ({suyos.filter((p) => p.minutos).length})
                    </button>
                  )}
                  {abierta === c.id && (
                    <ul className="mt-2 divide-y divide-borde">
                      {suyos.map((p) => (
                        <li key={p.id} className="flex items-center gap-2 py-1.5 text-sm">
                          <span className="min-w-0 flex-1">{p.nombre}</span>
                          <input aria-label={`Minutos de ${p.nombre}`} type="number" min={1} max={240} inputMode="numeric" placeholder={String(c.minutos ?? DEMORA_FIJA)}
                            defaultValue={p.minutos ?? ""} onBlur={(e) => guardarProd(p, aMinutos(e.target.value))}
                            className="w-16 rounded-xl border border-borde bg-papel px-2 py-1 text-right" /> min
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-4 text-xs text-suave">Los cambios valen para los pedidos que entren de ahora en más.</p>
      </aside>
    </div>
  );
}
