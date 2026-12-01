// Dirección pública del sistema para todo lo que sale hacia afuera: enlaces de los correos (confirmar cuenta,
// recuperar contraseña), los QR de las mesas y los datos de acceso del equipo.
// Las direcciones *.vercel.app del proyecto piden iniciar sesión en Vercel, así que nunca se usan para esto.
// En la computadora de desarrollo (localhost) se usa la dirección local para poder probar.
const PUBLICA = (process.env.NEXT_PUBLIC_SITE_URL || "https://mesamatch.com").replace(/\/$/, "");

export function urlPublica() {
  if (typeof window !== "undefined" && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) return window.location.origin;
  return PUBLICA;
}
