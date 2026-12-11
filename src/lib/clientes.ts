// Clientes del local (plan PRO): una sola lista con el Club, el mostrador y las reservas, unidos por WhatsApp.
import { numeroWhatsapp } from "@/lib/club";

export type Origen = "club" | "mostrador" | "reservas";
export type Cliente = {
  clave: string;
  nombre: string;
  telefono: string | null;
  email: string | null;
  visitas: number;
  gasto: number;
  primera: string;
  ultima: string | null;
  origenes: Origen[];
  socio: boolean;
  promos: boolean;
  baja: boolean;
  cumple_dia: number | null;
  cumple_mes: number | null;
};

export type Segmento = "todos" | "nuevos" | "frecuentes" | "dormidos" | "mejores" | "cumple";

export const DIAS_DORMIDO = 30;
export const VISITAS_FRECUENTE = 4;

export const SEGMENTOS: { id: Segmento; texto: string; ayuda: string }[] = [
  { id: "todos", texto: "Todos", ayuda: "Todos tus clientes con WhatsApp o email." },
  { id: "nuevos", texto: "Nuevos", ayuda: "Vinieron por primera vez en los últimos 30 días." },
  { id: "frecuentes", texto: "Frecuentes", ayuda: `Vinieron ${VISITAS_FRECUENTE} veces o más.` },
  { id: "dormidos", texto: "Dormidos", ayuda: `No vienen hace más de ${DIAS_DORMIDO} días.` },
  { id: "mejores", texto: "Mejores clientes", ayuda: "Los que más gastaron (el 20% de arriba)." },
  { id: "cumple", texto: "Cumplen este mes", ayuda: "Cumplen años este mes." },
];

export const ORIGEN: Record<Origen, string> = { club: "Club", mostrador: "Mostrador", reservas: "Reservas" };

export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

const DIA = 86400000;

export function diasDesde(iso: string | null, ahora = Date.now()) {
  if (!iso) return null;
  return Math.max(0, Math.floor((ahora - new Date(iso).getTime()) / DIA));
}

/** Cuánto hay que gastar para estar entre los mejores: el 20% de arriba de los que gastaron algo. */
export function pisoMejores(lista: Cliente[]) {
  const gastos = lista.map((c) => Number(c.gasto)).filter((g) => g > 0).sort((a, b) => b - a);
  if (!gastos.length) return Infinity;
  return gastos[Math.max(0, Math.ceil(gastos.length * 0.2) - 1)];
}

export function enSegmento(c: Cliente, s: Segmento, piso: number, ahora = new Date()) {
  const t = ahora.getTime();
  switch (s) {
    case "todos": return true;
    case "nuevos": return (diasDesde(c.primera, t) ?? 999) <= 30;
    case "frecuentes": return c.visitas >= VISITAS_FRECUENTE;
    case "dormidos": { const d = diasDesde(c.ultima ?? c.primera, t); return d !== null && d > DIAS_DORMIDO; }
    case "mejores": return Number(c.gasto) > 0 && Number(c.gasto) >= piso;
    case "cumple": return c.cumple_mes === ahora.getMonth() + 1;
  }
}

export function contarSegmentos(lista: Cliente[], ahora = new Date()) {
  const piso = pisoMejores(lista);
  return Object.fromEntries(SEGMENTOS.map((s) => [s.id, lista.filter((c) => enSegmento(c, s.id, piso, ahora)).length])) as Record<Segmento, number>;
}

export const textoCumple = (c: Pick<Cliente, "cumple_dia" | "cumple_mes">) =>
  c.cumple_dia && c.cumple_mes ? `${c.cumple_dia} de ${MESES[c.cumple_mes - 1]}` : "";

/** Mensaje sugerido para cada segmento ({nombre} y {local} se completan). */
export const MENSAJES: Record<Segmento, string> = {
  todos: "¡Hola {nombre}! Te escribimos de {local}. ",
  nuevos: "¡Hola {nombre}! Gracias por venir a {local}. Nos encantó tenerte. ¡Te esperamos de nuevo!",
  frecuentes: "¡Hola {nombre}! Gracias por elegirnos siempre en {local}. La próxima te invitamos algo rico 😊",
  dormidos: "¡Hola {nombre}! Hace mucho que no te vemos por {local} y te extrañamos. ¡Pasá cuando quieras!",
  mejores: "¡Hola {nombre}! Sos de nuestros mejores clientes en {local}. Gracias por estar siempre.",
  cumple: "¡Feliz cumpleaños, {nombre}! 🎉 En {local} te queremos regalar algo en tu mes. ¡Te esperamos!",
};

export const primerNombre = (n: string) => n.trim().split(/\s+/)[0] ?? n;

export const completar = (m: string, c: Pick<Cliente, "nombre">, local: string) =>
  m.replaceAll("{nombre}", primerNombre(c.nombre)).replaceAll("{local}", local);

export function enlaceWhatsappCliente(c: Pick<Cliente, "telefono" | "nombre">, mensaje: string, local: string) {
  if (!c.telefono) return null;
  return `https://wa.me/${numeroWhatsapp(c.telefono)}?text=${encodeURIComponent(completar(mensaje, c, local))}`;
}

/** Planilla para Excel (separada por punto y coma, como abre Excel en español). */
export function planillaClientes(lista: Cliente[]) {
  const celda = (v: unknown) => {
    const s = v == null ? "" : String(v);
    const seguro = /^[=+\-@]/.test(s) ? "'" + s : s;
    return /[;"\n]/.test(seguro) ? `"${seguro.replaceAll('"', '""')}"` : seguro;
  };
  const filas = [
    ["Nombre", "WhatsApp", "Email", "Visitas", "Gastó", "Primera vez", "Última vez", "Cumpleaños", "Viene de", "Acepta promos"],
    ...lista.map((c) => [
      c.nombre, c.telefono, c.email, c.visitas, Math.round(Number(c.gasto)),
      c.primera?.slice(0, 10), c.ultima?.slice(0, 10), textoCumple(c),
      c.origenes.map((o) => ORIGEN[o]).join(", "), c.socio ? (c.promos ? "Sí" : "No") : "",
    ]),
  ];
  return "﻿" + filas.map((f) => f.map(celda).join(";")).join("\n");
}
