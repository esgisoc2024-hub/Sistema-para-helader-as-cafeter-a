"use client";

// Piezas de Reportes que usan la versión de todos los planes y la de PRO.
import type { ReactNode } from "react";

export interface Tiempos {
  pedidos: number; promedio: number | null; tarde: number;
  por_hora: { hora: number; promedio: number; pedidos: number }[];
  por_producto: { nombre: string; promedio: number; pedidos: number; objetivo: number }[];
}

export function TiemposCocina({ t }: { t: Tiempos }) {
  const pctTarde = t.pedidos ? Math.round((t.tarde / t.pedidos) * 100) : 0;
  const maxHora = Math.max(1, ...t.por_hora.map((h) => Number(h.promedio)));
  return (
    <section className="tarjeta mt-6 p-5">
      <h2 className="font-titulo text-lg">Tiempos de cocina</h2>
      <p className="text-sm text-suave">Desde que entra el pedido hasta que está listo, comparado con el tiempo que cargaste para cada producto.</p>
      {t.pedidos === 0 ? <p className="mt-3 text-sm text-suave">Todavía no hay pedidos terminados en este período.</p> : (
        <>
          <div className="mt-4 grid grid-cols-3 gap-3">
            <Dato titulo="Tarda en promedio" valor={`${t.promedio} min`} />
            <Dato titulo="Salieron a tiempo" valor={`${100 - pctTarde}%`} detalle={`${t.pedidos - t.tarde} de ${t.pedidos} pedidos`} />
            <Dato titulo="Salieron tarde" valor={String(t.tarde)} detalle={`${pctTarde}%`} />
          </div>
          <div className="mt-5 grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="mb-2 font-extrabold">Por hora del día</h3>
              <ol className="space-y-2">
                {t.por_hora.map((h) => (
                  <li key={h.hora} className="flex items-center gap-2 text-sm">
                    <span className="w-14 tabular-nums text-suave">{String(h.hora).padStart(2, "0")}:00</span>
                    <div className="h-2 flex-1 rounded-full bg-borde/60"><div className="h-2 rounded-full bg-frutilla" style={{ width: `${(Number(h.promedio) / maxHora) * 100}%` }} /></div>
                    <span className="w-24 text-right tabular-nums">{h.promedio} min · {h.pedidos}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <h3 className="mb-2 font-extrabold">Los que más tardan</h3>
              {t.por_producto.length === 0 ? <p className="text-sm text-suave">Hace falta más de un pedido por producto.</p> : (
                <ol className="divide-y divide-borde">
                  {t.por_producto.map((p) => (
                    <li key={p.nombre} className="flex justify-between gap-3 py-1.5 text-sm">
                      <span className="font-medium">{p.nombre}</span>
                      <span className={`tabular-nums ${Number(p.promedio) > p.objetivo ? "font-bold text-frutilla-osc" : "text-suave"}`}>{p.promedio} min (objetivo {p.objetivo})</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export function Dato({ titulo, valor, detalle, pie }: { titulo: string; valor: string; detalle?: string; pie?: ReactNode }) {
  return (
    <div className="tarjeta p-4">
      <p className="text-sm text-suave">{titulo}</p>
      <p className="mt-1 font-titulo text-2xl tabular-nums">{valor}</p>
      {detalle && <p className="mt-1 text-xs text-suave first-letter:uppercase">{detalle}</p>}
      {pie}
    </div>
  );
}

export function Ranking({ titulo, filas, max, vacio = "Sin ventas en este período." }: {
  titulo: string; filas: { nombre: string; valor: number; extra?: string }[]; max: number; vacio?: string;
}) {
  return (
    <section className="tarjeta p-5">
      <h2 className="mb-3 font-titulo text-lg">{titulo}</h2>
      {filas.length === 0 ? <p className="text-sm text-suave">{vacio}</p> : (
        <ol className="space-y-2.5">
          {filas.slice(0, 15).map((f) => (
            <li key={f.nombre}>
              <div className="flex justify-between gap-3 text-sm">
                <span className="font-medium">{f.nombre}</span>
                <span className="tabular-nums text-suave">{f.valor}{f.extra && ` · ${f.extra}`}</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-borde/60">
                <div className="h-2 rounded-full bg-frutilla" style={{ width: `${(f.valor / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
