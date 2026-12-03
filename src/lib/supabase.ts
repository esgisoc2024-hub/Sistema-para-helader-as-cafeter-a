import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CLAVE_PUBLICA, URL_SUPABASE } from "./supabaseConfig";
import { dominioCookies } from "./dominio";

let cliente: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (!cliente) {
    const dominio = typeof window !== "undefined" ? dominioCookies(window.location.hostname) : undefined;
    if (dominio) compartirSesionVieja(dominio);
    cliente = createBrowserClient(URL_SUPABASE, CLAVE_PUBLICA, dominio ? { cookieOptions: { domain: dominio } } : undefined);
  }
  return cliente;
}

// Las sesiones iniciadas antes de las direcciones por local quedaron guardadas solo para mesamatch.com.
// Se pasan una vez al dominio compartido para que nadie (ni las tablets del equipo) tenga que volver a entrar.
function compartirSesionVieja(dominio: string) {
  const MARCA = "sesion-compartida-1";
  try {
    if (localStorage.getItem(MARCA)) return;
    for (const par of document.cookie.split("; ")) {
      const i = par.indexOf("=");
      const nombre = par.slice(0, i);
      if (!nombre.startsWith("sb-")) continue;
      const valor = par.slice(i + 1);
      document.cookie = `${nombre}=; path=/; max-age=0`;
      document.cookie = `${nombre}=${valor}; domain=${dominio}; path=/; max-age=34560000; samesite=lax; secure`;
    }
    localStorage.setItem(MARCA, "1");
  } catch {}
}
