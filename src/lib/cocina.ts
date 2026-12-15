// Cocina con tiempos reales (plan PRO): semáforo, estaciones Cocina / Barra.
import type { Estacion, ItemPedido, Pedido } from "@/lib/tipos";

export const DEMORA_FIJA = 10; // minutos, sin PRO o sin tiempo cargado
export type Filtro = "todo" | Estacion;
export const ESTACIONES: { id: Estacion; texto: string }[] = [
  { id: "cocina", texto: "Cocina" },
  { id: "barra", texto: "Barra" },
];

export type Semaforo = "verde" | "amarillo" | "rojo";
/** Verde hasta el 70% del tiempo, amarillo hasta el 100%, rojo pasado. */
export function semaforo(espera: number, objetivo: number): Semaforo {
  if (espera > objetivo) return "rojo";
  if (espera >= objetivo * 0.7) return "amarillo";
  return "verde";
}

export const estacionDe = (it: Pick<ItemPedido, "estacion">): Estacion => it.estacion ?? "cocina";
export const estacionesDe = (p: Pick<Pedido, "items_pedido">) =>
  [...new Set((p.items_pedido ?? []).map(estacionDe))] as Estacion[];
export const estacionLista = (p: Pick<Pedido, "estaciones_listas">, e: Estacion) => (p.estaciones_listas ?? []).includes(e);

export function leerFiltro(): Filtro {
  try { const v = localStorage.getItem("cocina-estacion"); return v === "cocina" || v === "barra" ? v : "todo"; } catch { return "todo"; }
}
export function guardarFiltro(f: Filtro) { try { localStorage.setItem("cocina-estacion", f); } catch {} }
