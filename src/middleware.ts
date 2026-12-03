import { NextResponse, type NextRequest } from "next/server";
import { DOMINIO_BASE, SUBDOMINIOS_ACTIVOS, subdominioDeHost } from "@/lib/dominio";
import { CLAVE_PUBLICA, URL_SUPABASE } from "@/lib/supabaseConfig";

// Direcciones por local (nombre-del-local.mesamatch.com):
// - En la dirección de un local, la página de inicio es la del local (marca + carta para mirar).
// - Los QR y links viejos (mesamatch.com/m/<código>) pasan a la dirección del local. Si algo falla, se quedan
//   donde están: la carta anda igual en cualquier dirección, así que un QR impreso nunca deja de funcionar.
export async function middleware(req: NextRequest) {
  if (!SUBDOMINIOS_ACTIVOS) return NextResponse.next();
  const host = req.headers.get("host");
  const sub = subdominioDeHost(host);
  const { pathname } = req.nextUrl;

  if (sub) {
    if (pathname === "/") return NextResponse.rewrite(new URL(`/local/${sub}`, req.url));
    // Crear un local nuevo se hace desde la dirección general.
    if (pathname === "/registro" || pathname === "/bienvenida") return NextResponse.redirect(otraDireccion(req, host, null));
    return NextResponse.next();
  }

  // Dirección general: QR viejos de mesa → dirección del local. La carta de prueba de la página de inicio se queda acá.
  const qr = pathname.match(/^\/m\/([^/]+)\/?$/);
  if (qr && req.nextUrl.searchParams.get("demo") !== "1") {
    const destino = await subdominioDeMesa(decodeURIComponent(qr[1]));
    if (destino) {
      return NextResponse.redirect(otraDireccion(req, host, destino), 307);
    }
  }
  return NextResponse.next();
}

const esDesarrollo = (host: string | null) => /^(localhost|127\.0\.0\.1|[^.]+\.localhost)(:\d+)?$/.test(host ?? "");

/** Misma página en otra dirección: la de un local, o la general (sin local). */
function otraDireccion(req: NextRequest, host: string | null, local: string | null) {
  const ruta = req.nextUrl.pathname + req.nextUrl.search;
  if (esDesarrollo(host)) {
    const puerto = (host ?? "").match(/:(\d+)$/)?.[1];
    return `http://${local ? `${local}.` : ""}localhost${puerto ? `:${puerto}` : ""}${ruta}`;
  }
  return `https://${local ? `${local}.` : ""}${DOMINIO_BASE}${ruta}`;
}

async function subdominioDeMesa(codigo: string): Promise<string | null> {
  const corte = new AbortController();
  const t = setTimeout(() => corte.abort(), 1500);
  try {
    const r = await fetch(`${URL_SUPABASE}/rest/v1/rpc/subdominio_de_mesa`, {
      method: "POST",
      headers: { apikey: CLAVE_PUBLICA, "Content-Type": "application/json" },
      body: JSON.stringify({ p_codigo: codigo }),
      signal: corte.signal,
    });
    if (!r.ok) return null;
    const sub = await r.json();
    return typeof sub === "string" && /^[a-z0-9-]{3,30}$/.test(sub) ? sub : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export const config = {
  // Todo menos archivos (imágenes, íconos, _next).
  matcher: ["/((?!_next/|api/|.*\\..*).*)"],
};
