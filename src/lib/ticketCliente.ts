// Ticket para el cliente de una venta de mostrador: se imprime en la misma comandera (58 u 80 mm)
// o se manda por WhatsApp. No es factura: es el detalle de lo que compró y cómo pagó.
import { imprimirHtml, leerAjustes, textoEntrega, type AjustesComandera } from "@/lib/comandera";
import { precio } from "@/lib/formato";
import { numeroWhatsapp } from "@/lib/club";
import type { Entrega, MedioPago } from "@/lib/tipos";

export const NOMBRE_MEDIO: Record<MedioPago, string> = {
  efectivo: "Efectivo", qr: "QR / MP", tarjeta: "Tarjeta", transferencia: "Transferencia",
};

export interface VentaCobrada {
  pedido?: string; // para facturar después
  ticket: number;
  fecha: string; // ISO
  lineas: { cantidad: number; nombre: string; detalle: string; importe: number }[];
  subtotal: number;
  descuento: number;
  motivo: string | null;
  total: number;
  pagos: { medio: MedioPago; monto: number }[];
  vuelto: number | null;
  entrega: Entrega;
  cliente: { nombre?: string; telefono?: string; direccion?: string } | null;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export function htmlTicketCliente(v: VentaCobrada, local: { nombre: string; direccion?: string | null }, a: AjustesComandera) {
  const util = a.ancho === 58 ? 48 : 72;
  const base = (a.ancho === 58 ? 11 : 13) + (a.letraGrande ? 2 : 0);
  const fila = (izq: string, der: string, clase = "") => `<div class="fila ${clase}"><span>${izq}</span><span>${der}</span></div>`;
  const lineas = v.lineas.map((l) => `
    ${fila(`${l.cantidad} × ${esc(l.nombre)}`, precio(l.importe))}
    ${l.detalle ? `<div class="detalle">${esc(l.detalle)}</div>` : ""}`).join("");
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Ticket ${v.ticket}</title><style>
    @page { size: ${a.ancho}mm auto; margin: 0; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #fff; color: #000; }
    body { width: ${util}mm; margin: 0 auto; padding: 3mm 0 6mm; font: ${base}px/1.3 "Courier New", ui-monospace, monospace; }
    .centro { text-align: center; }
    .local { font-weight: 700; font-size: 1.2em; text-transform: uppercase; }
    .numero { margin: 2mm 0; font-size: 2em; font-weight: 900; }
    hr { border: 0; border-top: 1px dashed #000; margin: 2mm 0; }
    .fila { display: flex; justify-content: space-between; gap: 2mm; }
    .fila span:last-child { white-space: nowrap; }
    .detalle { padding-left: 2ch; font-size: .9em; }
    .total { font-size: 1.3em; font-weight: 900; }
    .chico { font-size: .85em; }
  </style></head><body>
    <div class="centro local">${esc(local.nombre)}</div>
    ${local.direccion ? `<div class="centro chico">${esc(local.direccion)}</div>` : ""}
    <div class="centro numero">N° ${v.ticket}</div>
    <div class="centro chico">${fechaHora(v.fecha)} · ${textoEntrega(v.entrega)}</div>
    ${v.cliente?.nombre ? `<div class="centro chico">${esc(v.cliente.nombre)}${v.cliente.direccion ? ` · ${esc(v.cliente.direccion)}` : ""}</div>` : ""}
    <hr>
    ${lineas}
    <hr>
    ${v.descuento > 0 ? fila("Subtotal", precio(v.subtotal)) + fila(`Descuento${v.motivo ? ` (${esc(v.motivo)})` : ""}`, `-${precio(v.descuento)}`) : ""}
    ${fila("TOTAL", precio(v.total), "total")}
    ${v.pagos.map((p) => fila(NOMBRE_MEDIO[p.medio], precio(p.monto), "chico")).join("")}
    ${v.vuelto && v.vuelto > 0 ? fila("Vuelto", precio(v.vuelto), "chico") : ""}
    <hr>
    <div class="centro chico">¡Gracias por tu compra!</div>
    <div class="centro chico">Comprobante no válido como factura</div>
  </body></html>`;
}

export function imprimirTicketCliente(v: VentaCobrada, local: { nombre: string; direccion?: string | null }, a = leerAjustes()) {
  imprimirHtml(htmlTicketCliente(v, local, a));
}

/** El mismo ticket, en texto para WhatsApp. */
export function textoTicketCliente(v: VentaCobrada, local: string) {
  const l = [`*${local}* · Ticket N° ${v.ticket}`, fechaHora(v.fecha), ""];
  v.lineas.forEach((x) => l.push(`${x.cantidad} × ${x.nombre}${x.detalle ? ` (${x.detalle})` : ""}: ${precio(x.importe)}`));
  l.push("");
  if (v.descuento > 0) l.push(`Subtotal: ${precio(v.subtotal)}`, `Descuento${v.motivo ? ` (${v.motivo})` : ""}: -${precio(v.descuento)}`);
  l.push(`*Total: ${precio(v.total)}*`);
  if (v.pagos.length) l.push(`Pagado con ${v.pagos.map((p) => `${NOMBRE_MEDIO[p.medio]} ${precio(p.monto)}`).join(" + ")}`);
  l.push("", "¡Gracias por tu compra!");
  return l.join("\n");
}

/** Link de WhatsApp: si hay teléfono abre el chat con el cliente; si no, el que use el local elige a quién mandarlo. */
export function enlaceTicketWhatsapp(v: VentaCobrada, local: string) {
  const texto = encodeURIComponent(textoTicketCliente(v, local));
  const tel = v.cliente?.telefono ? numeroWhatsapp(v.cliente.telefono) : "";
  return tel ? `https://wa.me/${tel}?text=${texto}` : `https://wa.me/?text=${texto}`;
}
