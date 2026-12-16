"use client";

// Reportes de Mesa Match PRO (módulo 9): fechas a elección, comparación con el período anterior,
// día y hora, canales, equipo, productos con ganancia, mesas, reservas, clientes y planilla para Excel.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { precio } from "@/lib/formato";
import { usePanel } from "@/components/PanelContexto";
import {
  CANAL, DIAS_LARGO, DIAS_SEMANA, RANGOS_PRO, cambio, diaCorto, diaNumero, fechaInput, margenPct, nombreMedio, periodo, planillaReporte,
  type ReportePro as Reporte, type RangoPro,
} from "@/lib/reportes";
import { Dato, Ranking, TiemposCocina, type Tiempos } from "./piezas";

const PESTANAS = { resumen: "Resumen", horarios: "Días y horarios", productos: "Productos", equipo: "Canales y equipo", salon: "Salón y clientes", cocina: "Cocina" } as const;
type Pestana = keyof typeof PESTANAS;

interface Opcion { grupo: string; nombre: string; veces: number }

export default function ReportePro() {
  const { negocio } = usePanel();
  const [rango, setRango] = useState<RangoPro>("hoy");
  const hoy = fechaInput(new Date());
  const [elegido, setElegido] = useState({ desde: fechaInput(new Date(Date.now() - 6 * 86400000)), hasta: hoy });
  const [pestana, setPestana] = useState<Pestana>("resumen");
  const [rep, setRep] = useState<Reporte | null>(null);
  const [antes, setAntes] = useState<Reporte | null>(null);
  const [tiempos, setTiempos] = useState<Tiempos | null>(null);
  const [opciones, setOpciones] = useState<Opcion[]>([]);
  const [error, setError] = useState("");

  const per = useMemo(() => periodo(rango, elegido), [rango, elegido]);

  const cargar = useCallback(async () => {
    setError("");
    const a = { p_desde: per.desde.toISOString(), p_hasta: per.hasta.toISOString() };
    const b = { p_desde: per.antes[0].toISOString(), p_hasta: per.antes[1].toISOString() };
    const [r, r0, t, o] = await Promise.all([
      supabase().rpc("reporte_pro", a), supabase().rpc("reporte_pro", b),
      supabase().rpc("tiempos_cocina", a), supabase().rpc("reporte", a),
    ]);
    if (r.error) { setError("No se pudo armar el reporte. Probá de nuevo en un rato."); return; }
    setRep(r.data as Reporte);
    setAntes(r0.data as Reporte | null);
    setTiempos(t.data as Tiempos | null);
    setOpciones(((o.data as { opciones?: Opcion[] } | null)?.opciones) ?? []);
  }, [per]);
  useEffect(() => { cargar(); }, [cargar]);

  function bajar() {
    if (!rep) return;
    const blob = new Blob([planillaReporte(rep, negocio.nombre, per.titulo)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `reportes-${fechaInput(per.desde)}-al-${fechaInput(new Date(per.hasta.getTime() - 1))}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto font-titulo text-2xl">Reportes</h1>
        <button onClick={bajar} disabled={!rep} className="btn inline-flex items-center gap-1.5 border border-borde bg-papel px-3 py-1.5 text-sm">
          <Download size={16} /> Bajar para Excel
        </button>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {(Object.keys(RANGOS_PRO) as RangoPro[]).map((r) => (
          <button key={r} onClick={() => setRango(r)}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold ${rango === r ? "bg-choco text-white" : "border border-borde bg-papel"}`}>{RANGOS_PRO[r]}</button>
        ))}
        {rango === "elegir" && (
          <span className="flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-1">Desde
              <input type="date" value={elegido.desde} max={hoy} onChange={(e) => e.target.value && setElegido((x) => ({ ...x, desde: e.target.value }))}
                className="rounded-xl border border-borde bg-papel px-2 py-1" /></label>
            <label className="flex items-center gap-1">hasta
              <input type="date" value={elegido.hasta} max={hoy} onChange={(e) => e.target.value && setElegido((x) => ({ ...x, hasta: e.target.value }))}
                className="rounded-xl border border-borde bg-papel px-2 py-1" /></label>
          </span>
        )}
      </div>

      <nav className="mb-5 flex gap-1 overflow-x-auto border-b border-borde" aria-label="Secciones del reporte">
        {(Object.keys(PESTANAS) as Pestana[]).map((p) => (
          <button key={p} onClick={() => setPestana(p)}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-semibold ${pestana === p ? "border-frutilla text-frutilla-osc" : "border-transparent text-suave"}`}>
            {PESTANAS[p]}
          </button>
        ))}
      </nav>

      {error ? <p className="tarjeta p-5 text-frutilla-osc">{error}</p> : !rep ? <p className="text-suave">Cargando…</p> : (
        <>
          {["resumen", "equipo", "salon"].includes(pestana) && <p className="mb-3 text-sm text-suave">Las flechas y los % comparan con {per.comparaCon}.</p>}
          {pestana === "resumen" && <Resumen r={rep} a={antes} />}
          {pestana === "horarios" && <Horarios r={rep} />}
          {pestana === "productos" && <Productos r={rep} opciones={opciones} />}
          {pestana === "equipo" && <Equipo r={rep} a={antes} />}
          {pestana === "salon" && <Salon r={rep} a={antes} />}
          {pestana === "cocina" && (tiempos ? <TiemposCocina t={tiempos} /> : <p className="text-suave">Sin datos de cocina.</p>)}
        </>
      )}
    </div>
  );
}

/* ───────── Piezas ───────── */

function Flecha({ ahora, antes, alReves = false, plata = false }: { ahora: number | null | undefined; antes: number | null | undefined; alReves?: boolean; plata?: boolean }) {
  const c = cambio(ahora, antes);
  if (c == null) return <p className="mt-1 text-xs text-suave">Sin datos para comparar</p>;
  const bueno = alReves ? c < 0 : c > 0;
  const color = c === 0 ? "text-suave" : bueno ? "text-menta" : "text-red-700";
  return <p className={`mt-1 text-xs font-bold ${color}`}>{c > 0 ? "▲" : c < 0 ? "▼" : "＝"} {Math.abs(c)}% <span className="font-normal text-suave">(antes {antes == null ? "—" : plata ? precio(Number(antes)) : String(Math.round(Number(antes) * 10) / 10)})</span></p>;
}

function Barras({ filas, formato = precio }: { filas: { nombre: string; valor: number; extra?: string }[]; formato?: (n: number) => string }) {
  const max = Math.max(1, ...filas.map((f) => Number(f.valor)));
  if (!filas.length) return <p className="text-sm text-suave">Sin datos en este período.</p>;
  return (
    <ol className="space-y-2.5">
      {filas.map((f) => (
        <li key={f.nombre} title={`${f.nombre}: ${formato(f.valor)}`}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="font-medium">{f.nombre}</span>
            <span className="tabular-nums text-suave">{formato(f.valor)}{f.extra && ` · ${f.extra}`}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-borde/60"><div className="h-2 rounded-full bg-frutilla" style={{ width: `${(Number(f.valor) / max) * 100}%` }} /></div>
        </li>
      ))}
    </ol>
  );
}

function Tarjeta({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <section className="tarjeta p-5">
      <h2 className="font-titulo text-lg">{titulo}</h2>
      {ayuda && <p className="text-sm text-suave">{ayuda}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

/* ───────── Resumen ───────── */

function Resumen({ r, a }: { r: Reporte; a: Reporte | null }) {
  const s = r.resumen, s0 = a?.resumen;
  const medios = Object.entries(r.por_medio).sort((x, y) => Number(y[1]) - Number(x[1]));
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Dato titulo="Cobrado" valor={precio(s.cobrado)} pie={<Flecha ahora={s.cobrado} antes={s0?.cobrado} plata />} />
        <Dato titulo="Ticket promedio" valor={s.ticket_promedio != null ? precio(s.ticket_promedio) : "—"} pie={<Flecha ahora={s.ticket_promedio} antes={s0?.ticket_promedio} plata />} />
        <Dato titulo="Pedidos" valor={String(s.pedidos)} pie={<Flecha ahora={s.pedidos} antes={s0?.pedidos} />} />
        <Dato titulo="Cobros" valor={String(s.cobros)} detalle="cuentas y ventas cobradas" pie={<Flecha ahora={s.cobros} antes={s0?.cobros} />} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Dato titulo="Descuentos dados" valor={precio(s.descuentos)} detalle={`en ${s.con_descuento} pedidos`} pie={<Flecha ahora={s.descuentos} antes={s0?.descuentos} alReves plata />} />
        <Dato titulo="Cancelados" valor={String(s.cancelados)} detalle={s.cancelados ? `${precio(s.cancelado_importe)} en pedidos` : undefined} pie={<Flecha ahora={s.cancelados} antes={s0?.cancelados} alReves />} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Tarjeta titulo="Medios de pago">
          <Barras filas={medios.map(([m, v]) => {
            const c = cambio(v, a?.por_medio[m]);
            return { nombre: nombreMedio(m), valor: Number(v), extra: c == null ? undefined : `${c > 0 ? "+" : ""}${c}%` };
          })} />
        </Tarjeta>
        <Tarjeta titulo="Descuentos por motivo" ayuda="Lo que se descontó en mostrador, con cupón o a mano.">
          <Barras filas={r.descuentos_motivo.map((d) => ({ nombre: d.motivo, valor: Number(d.importe), extra: `${d.veces} ${d.veces === 1 ? "vez" : "veces"}` }))} />
        </Tarjeta>
      </div>
    </>
  );
}

/* ───────── Días y horarios ───────── */

function Horarios({ r }: { r: Reporte }) {
  const maxDia = Math.max(1, ...r.por_dia.map((d) => Number(d.total)));
  const horas = r.calor.map((c) => c.hora);
  const desde = horas.length ? Math.min(...horas) : 0, hasta = horas.length ? Math.max(...horas) : -1;
  const columnas = Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i);
  const maxCalor = Math.max(1, ...r.calor.map((c) => Number(c.total)));
  const celda = (d: number, h: number) => Number(r.calor.find((c) => c.dia === d && c.hora === h)?.total ?? 0);
  const mejor = [...r.calor].sort((x, y) => Number(y.total) - Number(x.total))[0];
  const porDiaSemana = [1, 2, 3, 4, 5, 6, 7].map((d) => ({ d, t: r.calor.filter((c) => c.dia === d).reduce((s, c) => s + Number(c.total), 0) }));
  const mejorDia = [...porDiaSemana].sort((x, y) => y.t - x.t)[0];
  const porHora = columnas.map((h) => ({ h, t: r.calor.filter((c) => c.hora === h).reduce((s, c) => s + Number(c.total), 0) }));
  const mejorHora = [...porHora].sort((x, y) => y.t - x.t)[0];

  if (!r.por_dia.length) return <p className="tarjeta p-5 text-suave">Sin ventas cobradas en este período.</p>;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Dato titulo="El día que más vende" valor={mejorDia.t ? DIAS_LARGO[mejorDia.d - 1] : "—"} detalle={mejorDia.t ? precio(mejorDia.t) : undefined} />
        <Dato titulo="La hora que más vende" valor={mejorHora ? `${String(mejorHora.h).padStart(2, "0")}:00` : "—"} detalle={mejorHora ? precio(mejorHora.t) : undefined} />
        {mejor && <Dato titulo="El mejor momento" valor={`${DIAS_SEMANA[mejor.dia - 1]} ${String(mejor.hora).padStart(2, "0")}:00`} detalle={precio(mejor.total)} />}
      </div>

      <Tarjeta titulo="Ventas por día" ayuda="Lo cobrado cada día del período.">
        <div className="flex h-48 items-end gap-[2px] overflow-x-auto pb-1">
          {r.por_dia.map((d) => (
            <div key={d.dia} className="group flex h-full min-w-6 flex-1 flex-col items-center justify-end" title={`${diaCorto(d.dia)}: ${precio(d.total)} · ${d.cobros} cobros`}>
              <div className="w-full max-w-10 rounded-t bg-frutilla group-hover:bg-frutilla-osc" style={{ height: `${Math.max(2, (Number(d.total) / maxDia) * 100)}%` }} />
            </div>
          ))}
        </div>
        <div className="flex gap-[2px] overflow-x-auto text-[10px] text-suave">
          {r.por_dia.map((d, i) => (
            <span key={d.dia} className="min-w-6 flex-1 text-center">{r.por_dia.length <= 14 || i % Math.ceil(r.por_dia.length / 10) === 0 ? diaNumero(d.dia) : ""}</span>
          ))}
        </div>
      </Tarjeta>

      <Tarjeta titulo="Cuándo se vende más" ayuda="Día de la semana por hora. Cuanto más oscuro, más se cobró. Sirve para armar turnos.">
        <div className="overflow-x-auto">
          <table className="border-separate border-spacing-[2px] text-xs">
            <thead>
              <tr><th />{columnas.map((h) => <th key={h} className="px-0.5 font-normal text-suave">{String(h).padStart(2, "0")}</th>)}</tr>
            </thead>
            <tbody>
              {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                <tr key={d}>
                  <th className="pr-2 text-left font-semibold">{DIAS_SEMANA[d - 1]}</th>
                  {columnas.map((h) => {
                    const v = celda(d, h);
                    return (
                      <td key={h} title={`${DIAS_LARGO[d - 1]} ${String(h).padStart(2, "0")}:00 · ${precio(v)}`}
                        className="h-7 w-7 min-w-7 rounded bg-borde/40 p-0">
                        {v > 0 && <div className="h-7 w-full rounded bg-frutilla" style={{ opacity: 0.15 + 0.85 * (v / maxCalor) }} />}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Tarjeta>
    </div>
  );
}

/* ───────── Productos ───────── */

function Productos({ r, opciones }: { r: Reporte; opciones: Opcion[] }) {
  const [ver, setVer] = useState<"importe" | "unidades" | "ganancia">("importe");
  const sinCosto = r.productos.filter((p) => p.ganancia == null).length;
  const lista = [...r.productos].sort((x, y) => Number(y[ver] ?? -Infinity) - Number(x[ver] ?? -Infinity));
  const grupos = [...new Set(opciones.map((o) => o.grupo))];
  return (
    <div className="space-y-6">
      <Tarjeta titulo="Por categoría">
        <Tabla cab={["Categoría", "Unidades", "Vendido", "Ganancia"]}
          filas={r.categorias.map((c) => [c.categoria, String(c.unidades), precio(c.importe),
            c.ganancia == null ? "—" : `${precio(c.ganancia)}${c.costo_completo ? "" : " *"}`])} />
        {r.categorias.some((c) => !c.costo_completo && c.ganancia != null) && <p className="mt-2 text-xs text-suave">* Solo de los productos que tienen costo cargado.</p>}
      </Tarjeta>

      <Tarjeta titulo="Por producto" ayuda="La ganancia sale del costo cargado en Precios y márgenes o de la receta en Stock.">
        <div className="mb-3 flex flex-wrap gap-2 text-sm">
          {([["importe", "Más vendido en plata"], ["unidades", "Más unidades"], ["ganancia", "Más ganancia"]] as const).map(([k, t]) => (
            <button key={k} onClick={() => setVer(k)} className={`rounded-full px-3 py-1 font-semibold ${ver === k ? "bg-choco text-white" : "border border-borde bg-papel"}`}>{t}</button>
          ))}
        </div>
        <Tabla cab={["Producto", "Unidades", "Vendido", "Ganancia", "Margen"]}
          filas={lista.slice(0, 40).map((p) => {
            const m = margenPct(p.importe, p.ganancia);
            return [p.nombre, String(p.unidades), precio(p.importe), p.ganancia == null ? "sin costo" : precio(p.ganancia), m == null ? "—" : `${m}%`];
          })} />
        {sinCosto > 0 && <p className="mt-2 text-xs text-suave">{sinCosto} {sinCosto === 1 ? "producto no tiene" : "productos no tienen"} costo cargado: cargalo en Administración &gt; Precios y márgenes para ver la ganancia.</p>}
      </Tarjeta>

      <div className="grid gap-6 lg:grid-cols-2">
        <Tarjeta titulo="No se vendieron" ayuda="Productos disponibles en la carta que no tuvieron ninguna venta en el período.">
          {r.sin_vender.length === 0 ? <p className="text-sm text-suave">Se vendió todo lo de la carta. 🎉</p> : (
            <ul className="max-h-72 divide-y divide-borde overflow-y-auto text-sm">
              {r.sin_vender.map((p) => <li key={`${p.categoria}-${p.nombre}`} className="flex justify-between gap-3 py-1.5"><span className="font-medium">{p.nombre}</span><span className="text-suave">{p.categoria}</span></li>)}
            </ul>
          )}
        </Tarjeta>
        {grupos.map((g) => {
          const filas = opciones.filter((o) => o.grupo === g).map((o) => ({ nombre: o.nombre, valor: Number(o.veces) }));
          return <Ranking key={g} titulo={g === "Sabores" ? "Sabores más pedidos" : `${g}: lo más elegido`} filas={filas} max={Math.max(1, ...filas.map((f) => f.valor))} />;
        })}
      </div>
    </div>
  );
}

function Tabla({ cab, filas }: { cab: string[]; filas: string[][] }) {
  if (!filas.length) return <p className="text-sm text-suave">Sin ventas en este período.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="border-b border-borde text-left text-suave">{cab.map((c, i) => <th key={c} className={`py-1.5 font-semibold ${i ? "text-right" : ""}`}>{c}</th>)}</tr></thead>
        <tbody className="divide-y divide-borde">
          {filas.map((f, j) => <tr key={j}>{f.map((v, i) => <td key={i} className={`py-1.5 ${i ? "text-right tabular-nums" : "font-medium"}`}>{v}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

/* ───────── Canales y equipo ───────── */

function Equipo({ r, a }: { r: Reporte; a: Reporte | null }) {
  const total = r.canales.reduce((s, c) => s + Number(c.total), 0);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Tarjeta titulo="Por canal" ayuda="De dónde vienen los pedidos.">
        <Barras filas={r.canales.map((c) => {
          const antes = a?.canales.find((x) => x.canal === c.canal)?.total;
          const d = cambio(c.total, antes);
          return { nombre: CANAL[c.canal] ?? c.canal, valor: Number(c.total),
            extra: `${c.pedidos} ped. · ${total ? Math.round((Number(c.total) / total) * 100) : 0}%${d == null ? "" : ` · ${d > 0 ? "+" : ""}${d}%`}` };
        })} />
      </Tarjeta>
      <Tarjeta titulo="Por persona que cobró" ayuda="Lo que cobró cada uno del equipo, con el detalle por medio de pago.">
        {r.equipo.length === 0 ? <p className="text-sm text-suave">Sin cobros en este período.</p> : (
          <ul className="divide-y divide-borde">
            {r.equipo.map((e) => (
              <li key={e.nombre} className="py-2">
                <div className="flex justify-between gap-3"><span className="font-semibold">{e.nombre}</span><span className="tabular-nums font-semibold">{precio(e.total)}</span></div>
                <p className="text-xs text-suave">{e.cobros} cobros · {Object.entries(e.por_medio ?? {}).map(([m, v]) => `${nombreMedio(m)} ${precio(v)}`).join(" · ")}</p>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>
    </div>
  );
}

/* ───────── Salón y clientes ───────── */

function Salon({ r, a }: { r: Reporte; a: Reporte | null }) {
  const m = r.mesas, rs = r.reservas, c = r.clientes;
  const pctNoVino = rs.asistio + rs.no_vino ? Math.round((rs.no_vino / (rs.asistio + rs.no_vino)) * 100) : null;
  return (
    <div className="space-y-6">
      <Tarjeta titulo="Mesas" ayuda="Mesas cerradas en el período.">
        {m.cuentas === 0 ? <p className="text-sm text-suave">No se cerraron mesas en este período.</p> : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              <Dato titulo="Mesas atendidas" valor={String(m.cuentas)} pie={<Flecha ahora={m.cuentas} antes={a?.mesas.cuentas} />} />
              <Dato titulo="Gasto promedio por mesa" valor={m.gasto_promedio != null ? precio(m.gasto_promedio) : "—"} pie={<Flecha ahora={m.gasto_promedio} antes={a?.mesas.gasto_promedio} plata />} />
              <Dato titulo="Tiempo promedio en la mesa" valor={m.minutos_promedio != null ? `${m.minutos_promedio} min` : "—"} />
            </div>
            <div className="mt-4">
              <Tabla cab={["Mesa", "Veces", "Cobrado", "Promedio", "Minutos"]}
                filas={m.por_mesa.map((x) => [`Mesa ${x.numero}`, String(x.cuentas), precio(x.total), precio(x.promedio), String(x.minutos)])} />
            </div>
          </>
        )}
      </Tarjeta>

      <div className="grid gap-6 lg:grid-cols-2">
        <Tarjeta titulo="Reservas" ayuda="Reservas con fecha dentro del período.">
          {rs.total + rs.canceladas === 0 ? <p className="text-sm text-suave">Sin reservas en este período.</p> : (
            <div className="grid grid-cols-2 gap-3">
              <Dato titulo="Reservas" valor={String(rs.total)} detalle={`${rs.personas} personas`} pie={<Flecha ahora={rs.total} antes={a?.reservas.total} />} />
              <Dato titulo="No vinieron" valor={String(rs.no_vino)} detalle={pctNoVino != null ? `${pctNoVino}% de las marcadas` : "marcá quién vino en la agenda"} />
              <Dato titulo="Vinieron" valor={String(rs.asistio)} />
              <Dato titulo="Canceladas" valor={String(rs.canceladas)} />
            </div>
          )}
        </Tarjeta>
        <Tarjeta titulo="Clientes" ayuda="Clientes con WhatsApp o email (Club, mostrador y reservas) que vinieron en el período.">
          <div className="grid grid-cols-2 gap-3">
            <Dato titulo="Nuevos" valor={String(c.nuevos)} detalle="primera vez" pie={<Flecha ahora={c.nuevos} antes={a?.clientes.nuevos} />} />
            <Dato titulo="Volvieron" valor={String(c.volvieron)} detalle="ya habían venido" pie={<Flecha ahora={c.volvieron} antes={a?.clientes.volvieron} />} />
          </div>
        </Tarjeta>
      </div>
    </div>
  );
}
