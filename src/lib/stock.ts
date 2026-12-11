// Stock (plan PRO): insumos, recetas, compras y pedidos a proveedores.
import { numeroWhatsapp } from "@/lib/club";

export type Unidad = "unidad" | "kg" | "g" | "litro" | "ml" | "paquete" | "caja";
export const UNIDADES: { id: Unidad; texto: string; corto: string }[] = [
  { id: "unidad", texto: "Unidades", corto: "u." },
  { id: "kg", texto: "Kilos", corto: "kg" },
  { id: "g", texto: "Gramos", corto: "g" },
  { id: "litro", texto: "Litros", corto: "L" },
  { id: "ml", texto: "Mililitros", corto: "ml" },
  { id: "paquete", texto: "Paquetes", corto: "paq." },
  { id: "caja", texto: "Cajas", corto: "cajas" },
];
export const corto = (u: Unidad) => UNIDADES.find((x) => x.id === u)?.corto ?? u;

export interface Insumo {
  id: string; negocio_id: string; nombre: string; unidad: Unidad; stock: number; minimo: number; costo: number;
  proveedor_id: string | null; activo: boolean; actualizado_at: string;
}
export interface Receta { producto_id: string; insumo_id: string; cantidad: number }
export interface Movimiento {
  id: string; insumo_id: string; tipo: "compra" | "venta" | "anulacion" | "ajuste" | "conteo"; cantidad: number;
  stock_despues: number; costo: number | null; nota: string | null; creado_at: string;
}
export const TIPO_MOV: Record<Movimiento["tipo"], string> = {
  compra: "Compra", venta: "Venta", anulacion: "Pedido cancelado", ajuste: "Ajuste", conteo: "Conteo",
};

const num = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 });
export const cantidad = (n: number, u: Unidad) => `${num.format(Number(n))} ${corto(u)}`;

export const bajo = (i: Pick<Insumo, "stock" | "minimo">) => Number(i.minimo) > 0 && Number(i.stock) <= Number(i.minimo);

/** Cuánto pedir para quedar en el doble del mínimo (redondeado hacia arriba). */
export function sugerido(i: Pick<Insumo, "stock" | "minimo" | "unidad">) {
  const falta = Math.max(Number(i.minimo) * 2 - Math.max(Number(i.stock), 0), Number(i.minimo));
  return i.unidad === "g" || i.unidad === "ml" ? Math.ceil(falta / 100) * 100 : Math.ceil(falta);
}

export function mensajePedido(local: string, items: { nombre: string; cantidad: number; unidad: Unidad }[]) {
  const lineas = items.map((x) => `• ${cantidad(x.cantidad, x.unidad)} de ${x.nombre}`).join("\n");
  return `¡Hola! Te escribo de ${local}. Te quería hacer un pedido:\n${lineas}\n¿Me confirmás cuándo lo podés traer? ¡Gracias!`;
}

/** wa.me del proveedor si su contacto tiene un número; si no, abre WhatsApp para elegir a quién mandarlo. */
export function enlacePedido(contacto: string | null, texto: string) {
  const digitos = (contacto ?? "").replace(/\D/g, "");
  const num = digitos.length >= 8 ? numeroWhatsapp(contacto ?? "") : "";
  return `https://wa.me/${num}?text=${encodeURIComponent(texto)}`;
}
