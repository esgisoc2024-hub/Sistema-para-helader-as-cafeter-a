// Promociones de la carta. El precio que vale es siempre el que calcula el servidor al crear el pedido
// (cargar_items_pedido); esto repite la misma cuenta para mostrar el total del carrito antes de confirmar.

export type TipoPromo = "porcentaje" | "precio" | "nxm";

/** La promo que la carta muestra en un producto. */
export interface PromoProducto {
  id: string; nombre: string; tipo: TipoPromo; etiqueta: string;
  precio?: number;            // porcentaje y precio: precio base con la promo
  lleva?: number; paga?: number; // nxm
}

/** Promo vigente para la franja "Promos de hoy". */
export interface PromoVigente { id: string; nombre: string; etiqueta: string; en: string | null; hasta_hora: string | null }

/** Promo tal como se guarda (pantalla del dueño). */
export interface Promocion {
  id: string; negocio_id: string; nombre: string; tipo: TipoPromo; valor: number | null; lleva: number | null; paga: number | null;
  producto_id: string | null; categoria_id: string | null; dias: number[] | null;
  hora_desde: string | null; hora_hasta: string | null; desde: string | null; hasta: string | null; activa: boolean; creado_at: string;
}

/** Precio base de un producto teniendo en cuenta su promo unitaria (sin extras de opciones). */
export function precioBase(p: { precio: number; promo?: PromoProducto | null }) {
  return p.promo && p.promo.tipo !== "nxm" && p.promo.precio != null ? Number(p.promo.precio) : Number(p.precio);
}

interface Linea { promo?: PromoProducto | null; precioLista: number; unitario: number; cantidad: number }

/**
 * Total de un carrito con promos: las unitarias ya bajan el precio de la línea; en los "llevá N, pagá M"
 * salen gratis las unidades más baratas de cada grupo (igual que en el servidor).
 */
export function totalConPromos(lineas: Linea[]) {
  const total = lineas.reduce((s, l) => s + l.unitario * l.cantidad, 0);
  const sinPromo = lineas.reduce((s, l) => s + l.precioLista * l.cantidad, 0);
  const grupos = new Map<string, { lleva: number; paga: number; precios: number[] }>();
  for (const l of lineas) {
    if (l.promo?.tipo !== "nxm" || !l.promo.lleva || !l.promo.paga) continue;
    const g = grupos.get(l.promo.id) ?? { lleva: l.promo.lleva, paga: l.promo.paga, precios: [] };
    for (let i = 0; i < l.cantidad; i++) g.precios.push(l.unitario);
    grupos.set(l.promo.id, g);
  }
  let gratis = 0;
  for (const g of grupos.values()) {
    const n = Math.floor(g.precios.length / g.lleva) * (g.lleva - g.paga);
    gratis += g.precios.sort((a, b) => a - b).slice(0, n).reduce((s, x) => s + x, 0);
  }
  return { total: total - gratis, sinPromo, ahorro: sinPromo - (total - gratis) };
}

export const DIAS_CORTOS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
