// Píxel de Meta: se activa solo si NEXT_PUBLIC_META_PIXEL_ID está cargado (en Vercel o en .env.local).
export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "";

type Fbq = (accion: "track", evento: string, datos?: Record<string, unknown>) => void;

/** Manda un evento estándar de Meta (por ejemplo "CompleteRegistration"). Sin píxel no hace nada. */
export function eventoMeta(evento: string, datos?: Record<string, unknown>) {
  if (!META_PIXEL_ID || typeof window === "undefined") return;
  const fbq = (window as unknown as { fbq?: Fbq }).fbq;
  fbq?.("track", evento, datos);
}
