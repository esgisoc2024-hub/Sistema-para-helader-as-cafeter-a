// Medición de marketing: los eventos van a la capa de datos de Google Tag Manager (window.dataLayer).
// Desde GTM se reparten a Google Analytics 4, Google Ads y el Pixel de Meta (ver docs/marketing/).
// Si no hay contenedor de GTM configurado (NEXT_PUBLIC_GTM_ID vacío) los eventos quedan en la página y no salen.

import { PRECIOS_BASE } from "@/lib/suscripcion";

const gtm = (process.env.NEXT_PUBLIC_GTM_ID ?? "").trim();
export const GTM_ID = /^GTM-[A-Z0-9]+$/.test(gtm) ? gtm : "";
export const INSTAGRAM = "https://www.instagram.com/mesa.match/";

// Valor del evento "trial_iniciado" para Meta/Google: el precio mensual vigente del plan elegido (en pesos; sale de la base, con el de por defecto como respaldo).
// Meta marca como error los eventos StartTrial con valor 0 o sin valor.
export const valorPlan = (plan?: string | null, precios: Record<"basico" | "premium", number> = PRECIOS_BASE) =>
  Number(precios[plan === "premium" ? "premium" : "basico"]);
export const MONEDA = "ARS";

export type Evento =
  | "click_crear_local" // tocó un botón que lleva a /registro
  | "click_probar_carta" // abrió la carta de prueba
  | "click_instagram" // fue al perfil de Instagram
  | "sign_up" // creó su cuenta de prueba (conversión principal)
  | "trial_iniciado"; // su local quedó armado y entra al panel

type Ventana = Window & { dataLayer?: Record<string, unknown>[] };

export function medir(evento: Evento, datos: Record<string, string | number | boolean | null | undefined> = {}) {
  if (typeof window === "undefined") return;
  const w = window as Ventana;
  (w.dataLayer ??= []).push({ event: evento, ...datos });
}
