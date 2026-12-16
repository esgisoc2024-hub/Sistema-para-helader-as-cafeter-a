// Reportes PRO (módulo 9): tipos, períodos con su comparación y planilla para Excel.

export interface ReportePro {
  resumen: {
    cobrado: number; cobros: number; ticket_promedio: number | null; pedidos: number;
    descuentos: number; con_descuento: number; cancelados: number; cancelado_importe: number;
  };
  por_medio: Record<string, number>;
  descuentos_motivo: { motivo: string; veces: number; importe: number }[];
  por_dia: { dia: string; total: number; cobros: number }[];
  calor: { dia: number; hora: number; total: number }[]; // dia: 1 = lunes … 7 = domingo
  canales: { canal: Canal; pedidos: number; total: number }[];
  equipo: { nombre: string; cobros: number; total: number; por_medio: Record<string, number> | null }[];
  categorias: { categoria: string; unidades: number; importe: number; ganancia: number | null; costo_completo: boolean }[];
  productos: { nombre: string; categoria: string; unidades: number; importe: number; costo: number | null; ganancia: number | null }[];
  sin_vender: { nombre: string; categoria: string }[];
  mesas: {
    cuentas: number; gasto_promedio: number | null; minutos_promedio: number | null;
    por_mesa: { numero: number; cuentas: number; total: number; promedio: number; minutos: number }[];
  };
  reservas: { total: number; personas: number; asistio: number; no_vino: number; canceladas: number };
  clientes: { activos: number; nuevos: number; volvieron: number };
}

export type Canal = "mesa_qr" | "mesa_mozo" | "mostrador" | "llevar" | "delivery";
export const CANAL: Record<Canal, string> = {
  mesa_qr: "Mesa (pedido por QR)", mesa_mozo: "Mesa (pedido por el mozo)", mostrador: "Mostrador (come acá)",
  llevar: "Para llevar", delivery: "Delivery",
};

export const MEDIO: Record<string, string> = {
  efectivo: "Efectivo", qr: "QR", tarjeta: "Tarjeta", transferencia: "Transferencia",
};
export const nombreMedio = (m: string) => MEDIO[m] ?? m;

export const DIAS_SEMANA = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
export const DIAS_LARGO = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

export const RANGOS_PRO = { hoy: "Hoy", ayer: "Ayer", semana: "Últimos 7 días", mes: "Últimos 30 días", elegir: "Elegir fechas" } as const;
export type RangoPro = keyof typeof RANGOS_PRO;

const DIA = 86400000;
const inicioDe = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
/** "2026-12-16" (fecha local del navegador) */
export const fechaInput = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const deInput = (s: string) => { const [a, m, d] = s.split("-").map(Number); return new Date(a, m - 1, d); };

export interface Periodo { desde: Date; hasta: Date; antes: [Date, Date]; comparaCon: string; titulo: string }

/** Período elegido y el anterior de la misma cantidad de días (hoy se compara con ayer hasta la misma hora). */
export function periodo(r: RangoPro, elegido: { desde: string; hasta: string }, ahora = new Date()): Periodo {
  const hoy = inicioDe(ahora);
  let desde: Date, hasta: Date, comparaCon: string, titulo: string;
  if (r === "hoy") { desde = hoy; hasta = ahora; comparaCon = "ayer a esta hora"; titulo = "hoy"; }
  else if (r === "ayer") { desde = new Date(hoy.getTime() - DIA); hasta = hoy; comparaCon = "anteayer"; titulo = "ayer"; }
  else if (r === "semana") { desde = new Date(hoy.getTime() - 6 * DIA); hasta = ahora; comparaCon = "los 7 días anteriores"; titulo = "últimos 7 días"; }
  else if (r === "mes") { desde = new Date(hoy.getTime() - 29 * DIA); hasta = ahora; comparaCon = "los 30 días anteriores"; titulo = "últimos 30 días"; }
  else {
    let a = deInput(elegido.desde), b = deInput(elegido.hasta);
    if (b < a) [a, b] = [b, a];
    desde = a; hasta = new Date(b.getTime() + DIA);
    const n = Math.round((hasta.getTime() - desde.getTime()) / DIA);
    comparaCon = n === 1 ? "el día anterior" : `los ${n} días anteriores`;
    titulo = n === 1 ? fechaCorta(desde) : `${fechaCorta(desde)} al ${fechaCorta(b)}`;
  }
  const dias = Math.max(1, Math.ceil((hasta.getTime() - desde.getTime()) / DIA - 1e-9));
  return { desde, hasta, antes: [new Date(desde.getTime() - dias * DIA), new Date(hasta.getTime() - dias * DIA)], comparaCon, titulo };
}

export const fechaCorta = (d: Date) => d.toLocaleDateString("es-AR", { day: "numeric", month: "short" });
export const diaNumero = (iso: string) => { const d = deInput(iso); return `${d.getDate()}/${d.getMonth() + 1}`; };
export const diaCorto = (iso: string) => deInput(iso).toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "numeric" });

/** Cambio en % contra el período anterior; null si antes no hubo nada. */
export function cambio(ahora: number | null | undefined, antes: number | null | undefined): number | null {
  const a = Number(ahora ?? 0), b = Number(antes ?? 0);
  if (!b) return null;
  return Math.round(((a - b) / b) * 100);
}

export const margenPct = (importe: number, ganancia: number | null) =>
  ganancia == null || !Number(importe) ? null : Math.round((Number(ganancia) / Number(importe)) * 100);

// ── Planilla para Excel (CSV con ; y BOM, como la de Clientes) ──
const celda = (v: unknown) => {
  const s = v == null ? "" : String(v);
  const seguro = /^[=+\-@]/.test(s) ? "'" + s : s;
  return /[;"\n]/.test(seguro) ? `"${seguro.replaceAll('"', '""')}"` : seguro;
};
const n = (v: number | null | undefined) => (v == null ? "" : Math.round(Number(v)));

export function planillaReporte(r: ReportePro, nombreLocal: string, titulo: string) {
  const f: unknown[][] = [];
  const bloque = (t: string, cab: string[], filas: unknown[][]) => { f.push([], [t], cab, ...filas); };
  f.push([`Reportes de ${nombreLocal}`], [`Período: ${titulo}`]);
  bloque("Resumen", ["Dato", "Valor"], [
    ["Cobrado", n(r.resumen.cobrado)], ["Cobros", r.resumen.cobros], ["Ticket promedio", n(r.resumen.ticket_promedio)],
    ["Pedidos", r.resumen.pedidos], ["Descuentos", n(r.resumen.descuentos)], ["Pedidos con descuento", r.resumen.con_descuento],
    ["Cancelados", r.resumen.cancelados], ["Importe cancelado", n(r.resumen.cancelado_importe)],
  ]);
  bloque("Medios de pago", ["Medio", "Cobrado"], Object.entries(r.por_medio).map(([m, v]) => [nombreMedio(m), n(v)]));
  bloque("Descuentos por motivo", ["Motivo", "Veces", "Importe"], r.descuentos_motivo.map((d) => [d.motivo, d.veces, n(d.importe)]));
  bloque("Ventas por día", ["Día", "Cobrado", "Cobros"], r.por_dia.map((d) => [d.dia, n(d.total), d.cobros]));
  bloque("Ventas por día y hora", ["Día", "Hora", "Cobrado"],
    [...r.calor].sort((a, b) => a.dia - b.dia || a.hora - b.hora).map((c) => [DIAS_LARGO[c.dia - 1], `${String(c.hora).padStart(2, "0")}:00`, n(c.total)]));
  bloque("Por canal", ["Canal", "Pedidos", "Vendido"], r.canales.map((c) => [CANAL[c.canal] ?? c.canal, c.pedidos, n(c.total)]));
  bloque("Por persona que cobró", ["Persona", "Cobros", "Cobrado", "Detalle por medio"], r.equipo.map((e) => [
    e.nombre, e.cobros, n(e.total), Object.entries(e.por_medio ?? {}).map(([m, v]) => `${nombreMedio(m)} ${n(v)}`).join(" · "),
  ]));
  bloque("Por categoría", ["Categoría", "Unidades", "Vendido", "Ganancia"], r.categorias.map((c) => [c.categoria, c.unidades, n(c.importe), n(c.ganancia)]));
  bloque("Por producto", ["Producto", "Categoría", "Unidades", "Vendido", "Costo unitario", "Ganancia", "Margen %"], r.productos.map((p) => [
    p.nombre, p.categoria, p.unidades, n(p.importe), n(p.costo), n(p.ganancia), margenPct(p.importe, p.ganancia) ?? "",
  ]));
  bloque("Productos sin ventas", ["Producto", "Categoría"], r.sin_vender.map((p) => [p.nombre, p.categoria]));
  bloque("Mesas", ["Mesa", "Cuentas", "Cobrado", "Promedio por cuenta", "Minutos promedio"], r.mesas.por_mesa.map((m) => [m.numero, m.cuentas, n(m.total), n(m.promedio), m.minutos]));
  bloque("Reservas", ["Dato", "Valor"], [["Reservas", r.reservas.total], ["Personas", r.reservas.personas], ["Vinieron", r.reservas.asistio], ["No vinieron", r.reservas.no_vino], ["Canceladas", r.reservas.canceladas]]);
  bloque("Clientes", ["Dato", "Valor"], [["Vinieron en el período", r.clientes.activos], ["Nuevos", r.clientes.nuevos], ["Volvieron", r.clientes.volvieron]]);
  return "﻿" + f.map((fila) => fila.map(celda).join(";")).join("\n");
}
