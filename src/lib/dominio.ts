// Dirección propia de cada local: nombre-del-local.mesamatch.com (carta, QR y panel del local).
// Se prende con NEXT_PUBLIC_SUBDOMINIOS=1 una vez que el dominio comodín (*.mesamatch.com) anda en Vercel.
// Apagado, todo sigue como antes: una sola dirección para todos.

export const DOMINIO_BASE = (process.env.NEXT_PUBLIC_DOMINIO_BASE || "mesamatch.com").toLowerCase();
export const SUBDOMINIOS_ACTIVOS = process.env.NEXT_PUBLIC_SUBDOMINIOS === "1";

// Direcciones de la plataforma que no son de ningún local.
const DEL_SISTEMA = new Set(["www"]);

const esLocalhost = (h: string) => h === "localhost" || h === "127.0.0.1" || h.endsWith(".localhost");

/** De "nahuel.mesamatch.com" (o "nahuel.localhost:3000" en la computadora de desarrollo) saca "nahuel". */
export function subdominioDeHost(host: string | null | undefined): string | null {
  const h = (host ?? "").toLowerCase().replace(/:\d+$/, "");
  let sub: string | null = null;
  if (h.endsWith(`.${DOMINIO_BASE}`)) sub = h.slice(0, -DOMINIO_BASE.length - 1);
  else if (h.endsWith(".localhost")) sub = h.slice(0, -".localhost".length);
  if (!sub || sub.includes(".") || DEL_SISTEMA.has(sub)) return null;
  return sub;
}

/** Dominio de las cookies de sesión: compartido entre mesamatch.com y todos los locales para no pedir login de nuevo. */
export function dominioCookies(hostname: string): string | undefined {
  const h = hostname.toLowerCase();
  if (!SUBDOMINIOS_ACTIVOS) return undefined;
  if (h === DOMINIO_BASE || h.endsWith(`.${DOMINIO_BASE}`)) return `.${DOMINIO_BASE}`;
  return undefined;
}

/** Dirección de un local. Con los subdominios apagados, la dirección general de siempre. */
export function urlDelLocal(subdominio: string | null | undefined, general: string): string {
  if (!SUBDOMINIOS_ACTIVOS || !subdominio) return general;
  if (typeof window !== "undefined" && esLocalhost(window.location.hostname)) {
    const { protocol, port } = window.location;
    return `${protocol}//${subdominio}.localhost${port ? `:${port}` : ""}`;
  }
  return `https://${subdominio}.${DOMINIO_BASE}`;
}

/** Lo que se muestra al dueño: "nahuel.mesamatch.com". */
export const textoDireccion = (subdominio: string) => `${subdominio}.${DOMINIO_BASE}`;

/** Mismas reglas que la base: 3 a 30 letras minúsculas, números o guiones, sin empezar ni terminar con guion. */
export const subdominioValido = (s: string) => /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(s) && !s.includes("--");

/** Pasa lo que escribe el dueño a formato de dirección mientras tipea. */
export function aSubdominio(texto: string): string {
  return texto.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9-]+/g, "-").replace(/-{2,}/g, "-").replace(/^-+/, "").slice(0, 30);
}
