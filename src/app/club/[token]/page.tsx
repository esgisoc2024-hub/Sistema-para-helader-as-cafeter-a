"use client";
// Tarjeta de sellos del socio, con el color del local. Es el link de los emails y los WhatsApp del Club.
// ?baja=1: el socio deja de recibir promos (la tarjeta sigue).
import { use, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { estiloMarca } from "@/lib/color";
import { TarjetaSellos } from "@/components/Club";
import type { Tarjeta } from "@/lib/club";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function TarjetaClub({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const pideBaja = useSearchParams().get("baja") === "1";
  const [t, setT] = useState<Tarjeta | null | undefined>(undefined);
  const [baja, setBaja] = useState(false);

  useEffect(() => {
    if (!UUID.test(token)) { setT(null); return; }
    supabase().rpc("club_tarjeta", { p_token: token }).then(({ data }) => setT((data as Tarjeta | null) ?? null));
  }, [token]);

  async function darDeBaja() {
    const { error } = await supabase().rpc("club_baja", { p_token: token });
    if (!error) { setBaja(true); setT((x) => x && { ...x, recibe_promos: false, promo: null }); }
  }

  if (t === undefined) return <main className="grid min-h-dvh place-items-center text-suave">Cargando tu tarjeta…</main>;
  if (t === null) return <main className="grid min-h-dvh place-items-center p-8 text-center text-suave">No encontramos esta tarjeta.</main>;

  return (
    <main className="mx-auto min-h-dvh max-w-md space-y-5 px-4 py-8" style={estiloMarca(t.color)}>
      <header className="flex items-center gap-3">
        {t.logo_url
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={t.logo_url} alt="" className="h-14 w-14 rounded-2xl bg-papel object-contain shadow-md" />
          : <span className="grid h-14 w-14 place-items-center rounded-2xl bg-frutilla font-titulo text-2xl text-white">{t.negocio.slice(0, 1)}</span>}
        <div className="min-w-0">
          <h1 className="font-titulo text-3xl leading-none">{t.negocio}</h1>
          <p className="mt-1 text-suave">Tarjeta de {t.nombre.split(" ")[0]}</p>
        </div>
      </header>

      {!t.activo && <p className="tarjeta p-4 text-sm text-suave">El club de {t.negocio} está en pausa. Tus sellos quedan guardados.</p>}
      <TarjetaSellos t={t} />
      <p className="text-center text-sm text-suave">Sumás un sello por día cuando pedís desde el QR de la mesa.</p>

      {pideBaja && (
        <div className="tarjeta p-4 text-sm">
          {baja || !t.recibe_promos
            ? <p className="font-bold">Listo: no te vamos a mandar más promos. Tu tarjeta sigue funcionando.</p>
            : <>
                <p>¿No querés recibir más promos de {t.negocio}? Tu tarjeta de sellos sigue funcionando igual.</p>
                <button onClick={darDeBaja} className="btn-secundario mt-3 w-full">No quiero recibir más promos</button>
              </>}
        </div>
      )}
      <p className="text-center text-xs text-suave">Club hecho con Mesa Match</p>
    </main>
  );
}
