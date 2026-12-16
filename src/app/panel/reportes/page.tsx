"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { precio } from "@/lib/formato";
import Link from "next/link";
import { usePanel } from "@/components/PanelContexto";
import { estiloMarca } from "@/lib/color";
import { NOMBRE_PLAN } from "@/lib/suscripcion";
import { nombreMedio } from "@/lib/reportes";
import { Dato, Ranking } from "./piezas";
import ReportePro from "./ReportePro";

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
  const { negocio, usuario, suscripcion } = usePanel();
  const pro = (suscripcion?.plan_vigente ?? negocio.plan) === "premium" && usuario.rol === "duenio";
  return <div style={estiloMarca(negocio.color)}>{pro ? <ReportePro /> : <ReporteBasico />}</div>;
}

const MAS_EN_PRO = [
  "Fechas a elección y comparación con el período anterior",
  "Ventas por día y por hora",
  "Ticket promedio, descuentos y cancelados",
  "Ventas por canal y por persona que cobró",
  "Ganancia por producto y categoría",
  "Mesas, reservas y clientes",
  "Bajar todo a Excel",
];

/* Planes Mesa y Mesa Match: el reporte de siempre. */
function ReporteBasico() {
  const [rango, setRango] = useState<Rango>("hoy");
  const [rep, setRep] = useState<Reporte | null>(null);
  const { usuario } = usePanel();

  const cargar = useCallback(async () => {
    const [desde, hasta] = limites(rango);
    const args = { p_desde: desde.toISOString(), p_hasta: hasta.toISOString() };
    const r = await supabase().rpc("reporte", args);
    setRep(r.data as Reporte);
  }, [rango]);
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
                ...Object.entries(rep.por_medio).filter(([m]) => m !== "fiado").map(([m, v]) => `${nombreMedio(m)}: ${precio(v)}`),
                ...(Number(rep.fiado ?? 0) > 0 ? [`fiado (sin cobrar): ${precio(rep.fiado ?? 0)}`] : []),
              ].join(" · ") || "—"} />
            <Dato titulo="Pedidos" valor={String(rep.pedidos)} />
            <Dato titulo="Espera promedio" valor={rep.espera_promedio_min != null ? `${rep.espera_promedio_min} min` : "—"} detalle="del pedido a “listo”" />
            <Dato titulo="Espera más larga" valor={rep.espera_max_min != null ? `${rep.espera_max_min} min` : "—"} />
          </div>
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
      {usuario.rol === "duenio" && (
        <section className="tarjeta mt-6 p-5">
          <h2 className="font-titulo text-lg">🔒 Más reportes en {NOMBRE_PLAN.premium}</h2>
          <ul className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            {MAS_EN_PRO.map((t) => <li key={t} className="text-suave">· {t}</li>)}
          </ul>
          <Link href="/panel/suscripcion" className="btn-primario mt-4 inline-block">Ver planes</Link>
        </section>
      )}
    </div>
  );
}
