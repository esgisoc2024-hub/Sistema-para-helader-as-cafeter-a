"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { precio } from "@/lib/formato";
import { usePanel } from "@/components/PanelContexto";

interface Tiempos {
  pedidos: number; promedio: number | null; tarde: number;
  por_hora: { hora: number; promedio: number; pedidos: number }[];
  por_producto: { nombre: string; promedio: number; pedidos: number; objetivo: number }[];
}

interface Reporte {
  ventas: number; fiado?: number; por_medio: Record<string, number>; pedidos: number;
  espera_promedio_min: number | null; espera_max_min: number | null;
  productos: { nombre: string; unidades: number; importe: number }[];
  opciones: { grupo: string; nombre: string; veces: number }[];
}

const RANGOS = { hoy: "Hoy", ayer: "Ayer", semana: "Últimos 7 días", mes: "Últimos 30 días" } as const;
type Rango = keyof typeof RANGOS;

function limites(r: Rango): [Date, Date] {
  const inicioHoy = new Date(); inicioHoy.setHours(0, 0, 0, 0);
  const dia = 86400000;
  if (r === "hoy") return [inicioHoy, new Date()];
  if (r === "ayer") return [new Date(inicioHoy.getTime() - dia), inicioHoy];
  return [new Date(inicioHoy.getTime() - (r === "semana" ? 6 : 29) * dia), new Date()];
}

export default function Reportes() {
  const [rango, setRango] = useState<Rango>("hoy");
  const [rep, setRep] = useState<Reporte | null>(null);
  const [tiempos, setTiempos] = useState<Tiempos | null>(null);
  const { negocio, usuario, suscripcion } = usePanel();
  const pro = (suscripcion?.plan_vigente ?? negocio.plan) === "premium" && usuario.rol === "duenio";

  const cargar = useCallback(async () => {
    const [desde, hasta] = limites(rango);
    const args = { p_desde: desde.toISOString(), p_hasta: hasta.toISOString() };
    const [r, t] = await Promise.all([
      supabase().rpc("reporte", args),
      pro ? supabase().rpc("tiempos_cocina", args) : Promise.resolve({ data: null }),
    ]);
    setRep(r.data as Reporte);
    setTiempos(t.data as Tiempos | null);
  }, [rango, pro]);
  useEffect(() => { cargar(); }, [cargar]);

  const maxProd = Math.max(1, ...(rep?.productos.map((p) => Number(p.unidades)) ?? []));
  // Un ranking por grupo de opciones (Sabores, Leche, Tamaño…)
  const grupos = [...new Set(rep?.opciones.map((o) => o.grupo) ?? [])];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto font-titulo text-2xl">Reportes</h1>
        {(Object.keys(RANGOS) as Rango[]).map((r) => (
          <button key={r} onClick={() => setRango(r)}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold ${rango === r ? "bg-choco text-white" : "border border-borde bg-papel"}`}>{RANGOS[r]}</button>
        ))}
      </div>

      {!rep ? <p className="text-suave">Cargando…</p> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Dato titulo="Cobrado" valor={precio(rep.ventas)}
              detalle={[
                ...Object.entries(rep.por_medio).filter(([m]) => m !== "fiado").map(([m, v]) => `${m === "qr" ? "QR" : m}: ${precio(v)}`),
                ...(Number(rep.fiado ?? 0) > 0 ? [`fiado (sin cobrar): ${precio(rep.fiado ?? 0)}`] : []),
              ].join(" · ") || "—"} />
            <Dato titulo="Pedidos" valor={String(rep.pedidos)} />
            <Dato titulo="Espera promedio" valor={rep.espera_promedio_min != null ? `${rep.espera_promedio_min} min` : "—"} detalle="del pedido a “listo”" />
            <Dato titulo="Espera más larga" valor={rep.espera_max_min != null ? `${rep.espera_max_min} min` : "—"} />
          </div>
          {tiempos && <TiemposCocina t={tiempos} />}
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Ranking titulo="Productos más vendidos" filas={rep.productos.map((p) => ({ nombre: p.nombre, valor: Number(p.unidades), extra: precio(p.importe) }))} max={maxProd} />
            {grupos.map((g) => {
              const filas = rep.opciones.filter((o) => o.grupo === g).map((o) => ({ nombre: o.nombre, valor: Number(o.veces) }));
              return <Ranking key={g} titulo={g === "Sabores" ? "Sabores más pedidos" : `${g}: lo más elegido`} filas={filas}
                max={Math.max(1, ...filas.map((f) => f.valor))} />;
            })}
          </div>
        </>
      )}
    </div>
  );
}

function TiemposCocina({ t }: { t: Tiempos }) {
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

function Dato({ titulo, valor, detalle }: { titulo: string; valor: string; detalle?: string }) {
  return (
    <div className="tarjeta p-4">
      <p className="text-sm text-suave">{titulo}</p>
      <p className="mt-1 font-titulo text-2xl tabular-nums">{valor}</p>
      {detalle && <p className="mt-1 text-xs capitalize text-suave">{detalle}</p>}
    </div>
  );
}

function Ranking({ titulo, filas, max, vacio = "Sin ventas en este período." }: {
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
