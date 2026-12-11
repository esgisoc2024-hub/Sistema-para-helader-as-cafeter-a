// Reservas: horarios, fechas en hora de Argentina y el mensaje de WhatsApp.
// Argentina no tiene horario de verano: siempre UTC-3. Igual todo se muestra con la zona America/Argentina/Buenos_Aires.
import { numeroWhatsapp } from "@/lib/club";

export const ZONA = "America/Argentina/Buenos_Aires";
const OFFSET = "-03:00";

export interface Franja { desde: string; hasta: string }
export type EstadoReserva = "pendiente" | "confirmada" | "cancelada" | "asistio" | "no_vino";
export type OrigenReserva = "whatsapp" | "telefono" | "presencial" | "web" | "otro";

export interface ReservasConfig {
  negocio_id: string; activa: boolean; whatsapp: string | null; dias: number[]; franjas: Franja[];
  intervalo_min: number; duracion_min: number; capacidad_turno: number | null;
  min_personas: number; max_personas: number; anticipacion_min_horas: number; anticipacion_max_dias: number;
  mensaje: string | null; boton_en_carta: boolean;
}

export interface Reserva {
  id: string; negocio_id: string; inicio: string; personas: number; nombre: string; telefono: string | null;
  email: string | null; notas: string | null; mesa_id: string | null; estado: EstadoReserva; origen: OrigenReserva; creado_at: string;
  confirmacion_enviada_at?: string | null; recordatorio_enviado_at?: string | null;
}

/** Lo que devuelve reservas_local() para la página pública. */
export interface ReservasLocal {
  disponible: boolean; negocio: string; direccion?: string | null; logo_url: string | null; color: string | null;
  portada_url?: string | null; portada_tipo?: "imagen" | "video" | null;
  whatsapp?: string; dias?: number[]; franjas?: Franja[]; intervalo_min?: number;
  duracion_min?: number; capacidad_turno?: number | null;
  min_personas?: number; max_personas?: number; anticipacion_min_horas?: number; anticipacion_max_dias?: number; mensaje?: string | null;
}

export const CONFIG_INICIAL: Omit<ReservasConfig, "negocio_id"> = {
  activa: false, whatsapp: null, dias: [4, 5, 6, 0], franjas: [{ desde: "20:00", hasta: "23:00" }],
  intervalo_min: 30, duracion_min: 90, capacidad_turno: null, min_personas: 1, max_personas: 10,
  anticipacion_min_horas: 2, anticipacion_max_dias: 30, mensaje: null, boton_en_carta: true,
};

export const ESTADOS: { id: EstadoReserva; texto: string }[] = [
  { id: "confirmada", texto: "Confirmada" },
  { id: "asistio", texto: "Asistió" },
  { id: "no_vino", texto: "No vino" },
  { id: "cancelada", texto: "Cancelada" },
];
export const TEXTO_ESTADO: Record<EstadoReserva, string> = {
  pendiente: "Pendiente", confirmada: "Confirmada", cancelada: "Cancelada", asistio: "Asistió", no_vino: "No vino",
};
export const ORIGENES: { id: OrigenReserva; texto: string }[] = [
  { id: "whatsapp", texto: "WhatsApp" }, { id: "telefono", texto: "Teléfono" }, { id: "presencial", texto: "En el local" }, { id: "otro", texto: "Otro" },
];
export const DIAS_CORTOS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

// ── Fechas (siempre como "AAAA-MM-DD" en hora de Argentina) ──
const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-12-10" de hoy en Argentina. */
export function hoyAR(ahora = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);
}
export function sumarDias(fecha: string, n: number) {
  const d = new Date(`${fecha}T12:00:00${OFFSET}`);
  d.setUTCDate(d.getUTCDate() + n);
  return hoyAR(d);
}
/** 0 = domingo … 6 = sábado. */
export const diaSemana = (fecha: string) => new Date(`${fecha}T12:00:00${OFFSET}`).getUTCDay();
/** Fecha + hora de Argentina → instante (ISO con zona). */
export const instante = (fecha: string, hora: string) => `${fecha}T${hora}:00${OFFSET}`;
/** Instante → "21:00" en Argentina. */
export const horaAR = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-AR", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hour12: false });
/** Instante → "2026-12-10" en Argentina. */
export const fechaAR = (iso: string) => hoyAR(new Date(iso));

export function fechaLarga(fecha: string) {
  const t = new Date(`${fecha}T12:00:00${OFFSET}`).toLocaleDateString("es-AR", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long" });
  return t.charAt(0).toUpperCase() + t.slice(1);
}
export function fechaCorta(fecha: string) {
  return new Date(`${fecha}T12:00:00${OFFSET}`).toLocaleDateString("es-AR", { timeZone: ZONA, weekday: "short", day: "numeric", month: "numeric" });
}

const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
const hhmm = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

/** Horarios de una franja cada `intervalo` minutos: 20:00, 20:30 … (incluye "hasta"). */
export function horariosDe(franjas: Franja[], intervalo: number) {
  const todos = new Set<string>();
  for (const f of franjas) {
    for (let m = minutos(f.desde); m <= minutos(f.hasta); m += intervalo) todos.add(hhmm(m));
  }
  return [...todos].sort();
}

/** Horarios que el cliente puede elegir para una fecha (respeta días, anticipación mínima y que no sea pasado). */
export function horariosDisponibles(l: Pick<ReservasLocal, "dias" | "franjas" | "intervalo_min" | "anticipacion_min_horas">, fecha: string, ahora = Date.now()) {
  if (!l.dias?.includes(diaSemana(fecha))) return [];
  const limite = ahora + (l.anticipacion_min_horas ?? 0) * 3600_000;
  return horariosDe(l.franjas ?? [], l.intervalo_min ?? 30).filter((h) => new Date(instante(fecha, h)).getTime() >= limite);
}

/** Próximas fechas que el local toma reservas (y que todavía tienen algún horario). */
export function fechasDisponibles(l: ReservasLocal, ahora = Date.now()) {
  const hoy = hoyAR(new Date(ahora));
  const fechas: string[] = [];
  for (let i = 0; i <= (l.anticipacion_max_dias ?? 30); i++) {
    const f = sumarDias(hoy, i);
    if (horariosDisponibles(l, f, ahora).length > 0) fechas.push(f);
  }
  return fechas;
}

/** El mensaje que le llega al local por WhatsApp. */
export function mensajeReserva(local: string, d: { fecha: string; hora: string; personas: number; nombre: string; notas?: string }) {
  const personas = d.personas === 1 ? "1 persona" : `${d.personas} personas`;
  let t = `¡Hola ${local}! Quiero reservar una mesa para ${personas} el ${fechaLarga(d.fecha).toLowerCase()} a las ${d.hora}. Mi nombre es ${d.nombre.trim()}.`;
  if (d.notas?.trim()) t += `\nNota: ${d.notas.trim()}`;
  return t;
}
export const enlaceReservaWhatsapp = (numero: string, texto: string) =>
  `https://wa.me/${numeroWhatsapp(numero)}?text=${encodeURIComponent(texto)}`;

/** Personas reservadas por horario (sin contar canceladas ni "no vino"). */
export function personasPorHorario(reservas: Reserva[]) {
  const m = new Map<string, number>();
  for (const r of reservas) {
    if (r.estado === "cancelada" || r.estado === "no_vino") continue;
    const h = horaAR(r.inicio);
    m.set(h, (m.get(h) ?? 0) + r.personas);
  }
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
}

/** Cuántas personas hay en la mesa a una hora: suma las reservas que se cruzan con ese horario (cada una dura `duracion` min). */
export function ocupadasEn(fecha: string, hora: string, ocupacion: { inicio: string; personas: number }[], duracion: number) {
  const t = new Date(instante(fecha, hora)).getTime();
  const d = Math.max(duracion, 15) * 60_000;
  return ocupacion.reduce((s, o) => (Math.abs(new Date(o.inicio).getTime() - t) < d ? s + o.personas : s), 0);
}
/** Lo mismo pero a partir de las reservas de la agenda (no cuenta canceladas ni "no vino"). */
export const ocupacionDe = (reservas: Reserva[], excepto?: string) =>
  reservas.filter((r) => r.id !== excepto && r.estado !== "cancelada" && r.estado !== "no_vino").map((r) => ({ inicio: r.inicio, personas: r.personas }));

const nPersonas = (n: number) => (n === 1 ? "1 persona" : `${n} personas`);
const primerNombre = (n: string) => n.trim().split(/\s+/)[0] ?? "";

/** Mensaje que el local le manda al cliente para confirmar. */
export function mensajeConfirmacion(local: string, r: Pick<Reserva, "nombre" | "personas" | "inicio">) {
  return `¡Hola ${primerNombre(r.nombre)}! Te confirmamos tu reserva en ${local} para ${nPersonas(r.personas)} el ${fechaLarga(fechaAR(r.inicio)).toLowerCase()} a las ${horaAR(r.inicio)}. ¡Te esperamos!`;
}
/** Recordatorio para el mismo día o el día anterior. */
export function mensajeRecordatorio(local: string, r: Pick<Reserva, "nombre" | "personas" | "inicio">, hoy = hoyAR()) {
  const f = fechaAR(r.inicio);
  const cuando = f === hoy ? "hoy" : f === sumarDias(hoy, 1) ? "mañana" : `el ${fechaLarga(f).toLowerCase()}`;
  return `¡Hola ${primerNombre(r.nombre)}! Te recordamos tu reserva de ${cuando} en ${local} a las ${horaAR(r.inicio)} para ${nPersonas(r.personas)}. Si no podés venir, avisanos por acá. ¡Gracias!`;
}

export const urlReservas = (base: string, direccion: string) => `${base}/reservar/${direccion}`;
