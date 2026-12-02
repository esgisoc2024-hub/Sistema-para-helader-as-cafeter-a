"use client";
// Carga Google Tag Manager y mide los clics a los botones importantes de todo el sitio
// ("Crear mi local", "Probar la carta" e Instagram) sin tener que marcar cada botón.
// No se carga si se entra directo a la carta de un local (/m/…): ahí están los clientes de los locales,
// no los dueños a los que les hablamos, y no los medimos (lo dice la política de privacidad).
import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { GTM_ID, medir } from "@/lib/medicion";

export function Medicion() {
  const ruta = usePathname();
  const [cargar] = useState(() => !ruta.startsWith("/m/"));
  useEffect(() => {
    function alClic(e: MouseEvent) {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a) return;
      const url = new URL(a.href, window.location.href);
      const desde = window.location.pathname;
      const texto = a.textContent?.trim().slice(0, 60);
      if (url.hostname.endsWith("instagram.com")) medir("click_instagram", { desde, texto });
      else if (url.origin === window.location.origin && url.pathname === "/registro") medir("click_crear_local", { desde, texto, plan: url.searchParams.get("plan") ?? "basico" });
      else if (url.origin === window.location.origin && url.pathname.startsWith("/m/") && url.searchParams.get("demo") === "1") medir("click_probar_carta", { desde, texto });
    }
    document.addEventListener("click", alClic, { capture: true });
    return () => document.removeEventListener("click", alClic, { capture: true });
  }, []);

  if (!GTM_ID || !cargar) return null;
  return (
    <>
      <Script id="gtm" strategy="afterInteractive">
        {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM_ID}');`}
      </Script>
      <noscript>
        <iframe src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`} height="0" width="0" style={{ display: "none", visibility: "hidden" }} title="gtm" />
      </noscript>
    </>
  );
}
