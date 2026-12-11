// Comandera de cocina: imprime el ticket de cada pedido en la impresora térmica (58 u 80 mm) desde el navegador.
// Funciona con cualquier comandera que la computadora tenga instalada (USB, red o Bluetooth): el navegador la usa como
// una impresora más. Los ajustes son de cada computadora (se guardan en el navegador), porque la comandera está
// conectada a la de la cocina y no a la del dueño.
import { hora, textoOpciones } from "@/lib/formato";
import type { Pedido } from "@/lib/tipos";

export interface AjustesComandera {
  /** Ancho del papel en mm. */
  ancho: 58 | 80;
  /** Imprimir sola cada comanda nueva que entra. */
  automatica: boolean;
  copias: 1 | 2 | 3;
  letraGrande: boolean;
}

export const AJUSTES_INICIALES: AjustesComandera = { ancho: 80, automatica: false, copias: 1, letraGrande: false };
const CLAVE = "comandera";
const EVENTO = "comandera-cambio";

export function leerAjustes(): AjustesComandera {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE) ?? "null") as Partial<AjustesComandera> | null;
    if (!g) return AJUSTES_INICIALES;
    return {
      ancho: g.ancho === 58 ? 58 : 80,
      automatica: g.automatica === true,
      copias: g.copias === 2 || g.copias === 3 ? g.copias : 1,
      letraGrande: g.letraGrande === true,
    };
  } catch { return AJUSTES_INICIALES; }
}

export function guardarAjustes(a: AjustesComandera) {
  try { localStorage.setItem(CLAVE, JSON.stringify(a)); } catch {}
  window.dispatchEvent(new Event(EVENTO));
}

export function alCambiarAjustes(fn: () => void) {
  window.addEventListener(EVENTO, fn);
  window.addEventListener("storage", fn);
  return () => { window.removeEventListener(EVENTO, fn); window.removeEventListener("storage", fn); };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** "Para comer acá", "Para llevar" o "Delivery" (los pedidos de mostrador viejos no tienen tipo: eran para llevar). */
export function textoEntrega(e: Pedido["entrega"]) {
  return e === "aca" ? "Para comer acá" : e === "delivery" ? "Delivery" : "Para llevar";
}

export function tituloComanda(p: Pick<Pedido, "origen" | "numero_mesa" | "numero_ticket">) {
  return p.origen === "mostrador" ? `Mostrador N° ${p.numero_ticket ?? "-"}` : `Mesa ${p.numero_mesa ?? "-"}`;
}

/** Un ticket de comanda: grande lo que mira el cocinero (mesa, cantidades), sin precios. */
function htmlTicket(p: Pedido, local: string, copia: number, copias: number) {
  const items = (p.items_pedido ?? []).map((it) => `
    <div class="item">
      <div class="linea"><b class="cant">${it.cantidad}</b><b>${esc(it.nombre_producto)}</b></div>
      ${it.opciones.length ? `<div class="detalle">${esc(textoOpciones(it.opciones))}</div>` : ""}
      ${it.nota ? `<div class="nota">» ${esc(it.nota)}</div>` : ""}
    </div>`).join("");
  const origen = p.origen === "mostrador" ? `${textoEntrega(p.entrega)} · ya cobrado` : p.origen === "mozo" ? "Cargado por el mozo" : "Pedido desde el QR";
  const cliente = p.origen === "mostrador" && p.cliente_nombre
    ? `<div class="cliente"><b>${esc(p.cliente_nombre)}</b>${p.cliente_telefono ? ` · ${esc(p.cliente_telefono)}` : ""}${p.cliente_direccion ? `<br>${esc(p.cliente_direccion)}` : ""}</div>` : "";
  const unidades = (p.items_pedido ?? []).reduce((s, it) => s + it.cantidad, 0);
  return `
  <section class="ticket">
    <div class="local">${esc(local)}</div>
    <div class="tipo">COMANDA${copias > 1 ? ` · copia ${copia} de ${copias}` : ""}</div>
    <div class="mesa">${esc(tituloComanda(p))}</div>
    <div class="meta"><span>${hora(p.creado_at)}</span><span>#${esc(p.id.slice(0, 6).toUpperCase())}</span></div>
    <div class="meta">${origen}</div>
    ${cliente}
    <hr>
    ${items}
    <hr>
    <div class="pie">${unidades} ${unidades === 1 ? "unidad" : "unidades"}</div>
  </section>`;
}

export function htmlComandas(pedidos: Pedido[], local: string, a: AjustesComandera) {
  // El área imprimible real de una comandera es un poco menor que el papel.
  const util = a.ancho === 58 ? 48 : 72;
  const base = (a.ancho === 58 ? 12 : 14) + (a.letraGrande ? 3 : 0);
  const tickets = pedidos.flatMap((p) => Array.from({ length: a.copias }, (_, i) => htmlTicket(p, local, i + 1, a.copias))).join("");
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Comanda</title><style>
    @page { size: ${a.ancho}mm auto; margin: 0; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #fff; color: #000; }
    body { width: ${util}mm; margin: 0 auto; font: ${base}px/1.25 "Courier New", ui-monospace, monospace;
      -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .ticket { padding: 3mm 0 6mm; break-after: page; page-break-after: always; }
    .ticket:last-child { break-after: auto; page-break-after: auto; }
    .local { text-align: center; font-weight: 700; text-transform: uppercase; }
    .tipo { text-align: center; font-size: .85em; letter-spacing: .15em; }
    .mesa { margin: 2mm 0 1mm; padding: 1mm 0; text-align: center; font-size: 2em; font-weight: 900; line-height: 1.05;
      background: #000; color: #fff; }
    .meta { display: flex; justify-content: space-between; font-size: .9em; }
    hr { border: 0; border-top: 1px dashed #000; margin: 2mm 0; }
    .item { margin: 0 0 2mm; }
    .linea { display: flex; gap: 2mm; font-size: 1.25em; line-height: 1.15; }
    .cant { min-width: 2ch; }
    .cant::after { content: "×"; font-weight: 400; margin-left: 1px; }
    .detalle { padding-left: 4ch; }
    .nota { padding-left: 4ch; font-weight: 700; text-transform: uppercase; }
    .pie { text-align: center; font-size: .9em; }
    .cliente { margin-top: 1mm; padding: 1mm; border: 1px solid #000; }
  </style></head><body>${tickets}</body></html>`;
}

/** Imprime un HTML en un marco oculto, así la pantalla no se mueve. */
export function imprimirHtml(html: string) {
  const marco = document.createElement("iframe");
  marco.setAttribute("aria-hidden", "true");
  marco.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(marco);
  const doc = marco.contentDocument!;
  doc.open(); doc.write(html); doc.close();
  const quitar = () => setTimeout(() => marco.remove(), 1000);
  marco.contentWindow!.addEventListener("afterprint", quitar);
  setTimeout(() => {
    marco.contentWindow!.focus();
    marco.contentWindow!.print();
    setTimeout(quitar, 60000); // por si el navegador no avisa "afterprint"
  }, 150);
}

export function imprimirComandas(pedidos: Pedido[], local: string, a: AjustesComandera = leerAjustes()) {
  if (pedidos.length === 0) return;
  imprimirHtml(htmlComandas(pedidos, local, a));
}

/** Pedido inventado para la hoja de prueba. */
export function pedidoDePrueba(sector: string): Pedido {
  return {
    id: "prueba-0000", mesa_id: null, cuenta_id: "", numero_mesa: 7, numero_ticket: null, estado: "nuevo", origen: "qr",
    total: 0, creado_at: new Date().toISOString(), preparando_at: null, listo_at: null, entregado_at: null,
    items_pedido: [
      { id: "1", nombre_producto: "Hoja de prueba", cantidad: 1, precio_unitario: 0, opciones: [], nota: `Si leés esto, la comandera de ${sector.toLowerCase()} anda` },
      { id: "2", nombre_producto: "Milanesa napolitana", cantidad: 2, precio_unitario: 0,
        opciones: [{ grupo: "Guarnición", nombre: "Papas fritas", extra: 0 }], nota: "una sin jamón" },
      { id: "3", nombre_producto: "Agua sin gas", cantidad: 1, precio_unitario: 0, opciones: [], nota: null },
    ],
  };
}
