// Club del local (plan Premium): tipos y ayudantes. Ver la migración 20261208000026_club_del_local.sql.

export interface ClubConfig {
  activo: boolean; titulo: string; beneficio: string; sellos_meta: number; premio: string;
  promo: string; promo_codigo: string; promo_vence: string | null; promo_mensaje: string;
  dias_inactivo: number; auto_email: boolean;
}

export interface Socio {
  id: string; token: string; nombre: string; telefono: string | null; email: string | null; recibe_promos: boolean;
  sellos: number; visitas: number; ultima_visita: string | null; creado_at: string; ultimo_envio_at: string | null;
}

export interface ClubPanel { config: ClubConfig; guardado: boolean; socios: Socio[]; volvieron_30d: number; premios_30d: number }

export interface ClubMesa { clave: string; negocio: string; color: string; titulo: string; beneficio: string; premio: string; sellos_meta: number }

export interface Tarjeta {
  negocio: string; logo_url: string | null; color: string; activo: boolean; titulo: string; premio: string; sellos_meta: number;
  nombre: string; sellos: number; visitas: number; codigo_premio: string | null;
  promo: { texto: string; codigo: string; vence: string | null } | null; recibe_promos: boolean; sumado?: boolean;
}

/** Dónde guarda el celular del cliente su tarjeta de ese local. */
export const claveTarjeta = (clave: string) => `club-${clave}`;

export const fechaPromo = (iso: string | null) =>
  iso ? new Date(iso + "T12:00:00").toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" }) : "agotar stock";

/** Días desde la última visita (o desde que se sumó, si nunca volvió). */
export function diasSinVenir(s: Pick<Socio, "ultima_visita" | "creado_at">) {
  const desde = new Date(s.ultima_visita ?? s.creado_at).getTime();
  return Math.max(0, Math.floor((Date.now() - desde) / 86400000));
}

export const haceDias = (n: number) => (n === 0 ? "hoy" : n === 1 ? "ayer" : `hace ${n} días`);

/** El mensaje del dueño con {nombre}, {local}, {codigo} y {vence} reemplazados (igual que en la función "club"). */
export function completarMensaje(m: string, nombre: string, local: string, c: Pick<ClubConfig, "promo_codigo" | "promo_vence">) {
  return m.replaceAll("{nombre}", nombre).replaceAll("{local}", local).replaceAll("{codigo}", c.promo_codigo)
    .replaceAll("{vence}", fechaPromo(c.promo_vence));
}

/** Número para wa.me: solo dígitos, con 549 adelante si es un celular argentino escrito sin código de país. */
export function numeroWhatsapp(tel: string) {
  let d = tel.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) d = "549" + d;
  else if (d.startsWith("54") && !d.startsWith("549") && d.length === 12) d = "549" + d.slice(2);
  return d;
}

export const enlaceTarjeta = (token: string) =>
  `${typeof window !== "undefined" ? window.location.origin : "https://mesamatch.com"}/club/${token}`;

export function enlaceWhatsapp(s: Socio, local: string, c: ClubConfig) {
  const texto = `${completarMensaje(c.promo_mensaje, s.nombre.split(" ")[0], local, c)}\n\nTu tarjeta: ${enlaceTarjeta(s.token)}`;
  return `https://wa.me/${numeroWhatsapp(s.telefono ?? "")}?text=${encodeURIComponent(texto)}`;
}
