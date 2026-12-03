// La URL y la publishable key son públicas por diseño (el navegador las ve igual);
// la seguridad la dan las políticas RLS y las funciones de la base.
// Las variables de entorno, si están, tienen prioridad (útil para otro proyecto o local).
export const URL_SUPABASE = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://hwckowigwazcbsbmfkay.supabase.co";
export const CLAVE_PUBLICA = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_PQAgwHFgAKsb1DP7nDlTgQ_i0Hxocdc";
