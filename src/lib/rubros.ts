// Rubros que elige el dueño al crear la cuenta. Son los mismos que promociona la página de inicio.
// El rubro decide la carta de ejemplo (en la base: cargar_carta_ejemplo) y algunos textos del panel.
export type Rubro = "heladeria" | "cafeteria" | "restaurante" | "bar" | "pizzeria" | "panaderia" | "hamburgueseria" | "brunch";

export interface InfoRubro {
  nombre: string;
  emoji: string;
  /** Dónde se preparan los pedidos: la pantalla de comandas se llama así en el menú. */
  sector: "Barra" | "Cocina";
  /** Un producto típico, para la vista previa de la carta. */
  ejemplo: { nombre: string; precio: number };
  /** Idea para la foto o el video de portada. */
  portada: string;
}

export const RUBROS: Record<Rubro, InfoRubro> = {
  heladeria: { nombre: "Heladería", emoji: "🍦", sector: "Barra", ejemplo: { nombre: "Vasito 1/4 kg", precio: 6000 },
    portada: "Una foto de tu mejor helado o un video de 5 a 10 segundos sirviendo una copa." },
  cafeteria: { nombre: "Cafetería", emoji: "☕", sector: "Barra", ejemplo: { nombre: "Flat white", precio: 4200 },
    portada: "Una foto de tu barra o un video de 5 a 10 segundos sirviendo un latte." },
  restaurante: { nombre: "Restaurante", emoji: "🍽️", sector: "Cocina", ejemplo: { nombre: "Bife de chorizo", precio: 18500 },
    portada: "Una foto de tu plato estrella o un video de 5 a 10 segundos del salón." },
  bar: { nombre: "Bar", emoji: "🍸", sector: "Barra", ejemplo: { nombre: "Gin tonic", precio: 7500 },
    portada: "Una foto de tu trago de la casa o un video de 5 a 10 segundos preparándolo." },
  pizzeria: { nombre: "Pizzería", emoji: "🍕", sector: "Cocina", ejemplo: { nombre: "Pizza muzzarella", precio: 7500 },
    portada: "Una foto de tu pizza recién salida o un video de 5 a 10 segundos del horno." },
  panaderia: { nombre: "Panadería", emoji: "🥐", sector: "Barra", ejemplo: { nombre: "Medialunas x6", precio: 4800 },
    portada: "Una foto de tu vitrina o un video de 5 a 10 segundos de las medialunas saliendo del horno." },
  hamburgueseria: { nombre: "Hamburguesería", emoji: "🍔", sector: "Cocina", ejemplo: { nombre: "Doble cheddar", precio: 12500 },
    portada: "Una foto de tu hamburguesa estrella o un video de 5 a 10 segundos en la plancha." },
  brunch: { nombre: "Brunch", emoji: "🥞", sector: "Cocina", ejemplo: { nombre: "Tostadas francesas", precio: 9500 },
    portada: "Una foto de tu plato de brunch o un video de 5 a 10 segundos de una mesa servida." },
};

export const LISTA_RUBROS = Object.keys(RUBROS) as Rubro[];

export function esRubro(x: unknown): x is Rubro {
  return typeof x === "string" && x in RUBROS;
}

/** Info del rubro de un local; los locales viejos (o sin rubro) son heladerías. */
export function infoRubro(r: string | null | undefined): InfoRubro {
  return RUBROS[esRubro(r) ? r : "heladeria"];
}
