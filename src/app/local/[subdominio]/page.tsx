"use client";
// Página de inicio de cada local (nombre-del-local.mesamatch.com): su marca y su carta para mirar.
// Para pedir, el cliente escanea el QR de su mesa. El equipo entra al panel desde acá.
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { LogIn, MapPin, QrCode } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { estiloMarca } from "@/lib/color";
import { precio } from "@/lib/formato";
import { urlPublica } from "@/lib/url";
import { Fondo } from "@/components/Fondo";

interface LocalPublico {
  suspendido?: boolean;
  negocio: string; direccion?: string | null; logo_url?: string | null; color?: string | null;
  portada_url?: string | null; portada_tipo?: "imagen" | "video" | null;
  categorias?: { id: string; nombre: string; productos: { id: string; nombre: string; descripcion: string | null; precio: number; foto_url: string | null }[] }[];
}

export default function PaginaLocal({ params }: { params: Promise<{ subdominio: string }> }) {
  const { subdominio } = use(params);
  const [local, setLocal] = useState<LocalPublico | null | undefined>(undefined);

  useEffect(() => {
    supabase().rpc("local_publico", { p_subdominio: subdominio })
      .then(({ data, error }) => setLocal(error ? null : (data as LocalPublico | null)));
  }, [subdominio]);

  useEffect(() => { if (local?.negocio) document.title = `${local.negocio} · Carta`; }, [local]);

  if (local === undefined) return <Centro>Cargando…</Centro>;
  if (local === null) return (
    <Centro>
      <p>No encontramos este local.</p>
      <a href={urlPublica()} className="btn-primario mt-4">Ir a Mesa Match</a>
    </Centro>
  );
  if (local.suspendido) return <Centro>La carta de {local.negocio} no está disponible por acá en este momento.</Centro>;

  const categorias = local.categorias ?? [];
  return (
    <main className="mx-auto min-h-dvh max-w-xl pb-16" style={estiloMarca(local.color)}>
      <Fondo url={local.portada_url} tipo={local.portada_tipo} />
      <header className="flex items-center gap-3 px-4 pb-1 pt-6">
        {local.logo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={local.logo_url} alt="" className="h-16 w-16 shrink-0 -rotate-3 rounded-2xl bg-papel object-contain shadow-md" />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="sobre-fondo font-titulo text-4xl leading-none">{local.negocio}</h1>
          {local.direccion && <p className="sobre-fondo mt-1 flex items-center gap-1 text-sm font-semibold"><MapPin aria-hidden size={14} /> {local.direccion}</p>}
        </div>
      </header>

      <p className="mx-4 mt-4 flex items-center gap-2 rounded-2xl bg-papel/85 px-4 py-3 text-sm font-semibold">
        <QrCode aria-hidden size={18} className="shrink-0 text-frutilla" /> Para pedir, escaneá el QR de tu mesa.
      </p>

      {categorias.length > 1 && (
        <nav aria-label="Categorías" className="sticky top-0 z-10 flex gap-2 overflow-x-auto px-4 pb-2 pt-3 text-sm backdrop-blur-md">
          {categorias.map((c) => (
            <a key={c.id} href={`#cat-${c.id}`} className="shrink-0 rounded-full bg-papel/85 px-3.5 py-1.5 font-bold">{c.nombre}</a>
          ))}
        </nav>
      )}

      <div className="space-y-8 px-4 pt-4">
        {categorias.length === 0 && <p className="tarjeta p-6 text-center text-suave">Pronto vas a ver la carta acá.</p>}
        {categorias.map((c) => (
          <section key={c.id} id={`cat-${c.id}`} className="scroll-mt-20">
            <h2 className="sobre-fondo mb-4 font-titulo text-3xl">{c.nombre}</h2>
            <ul className="grid grid-cols-2 gap-3">
              {c.productos.map((p) => (
                <li key={p.id} className={`tarjeta overflow-hidden ${p.foto_url ? "flex flex-col" : "col-span-2 p-4"}`}>
                  {p.foto_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.foto_url} alt="" loading="lazy" className="aspect-[4/5] w-full object-cover" />
                  )}
                  <div className={p.foto_url ? "flex-1 p-3" : ""}>
                    <p className="text-lg font-extrabold leading-snug">{p.nombre}</p>
                    {p.descripcion && <p className="text-sm text-suave">{p.descripcion}</p>}
                    <p className="mt-1 font-extrabold text-frutilla">{precio(p.precio)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <footer className="mt-10 flex flex-col items-center gap-2 px-4 text-sm">
        <Link href="/login" className="btn-secundario"><LogIn aria-hidden size={16} /> Entrar al panel del local</Link>
        <a href={urlPublica()} className="sobre-fondo text-xs font-semibold opacity-80">Hecho con Mesa Match</a>
      </footer>
    </main>
  );
}

function Centro({ children }: { children: React.ReactNode }) {
  return <main className="grid min-h-dvh place-items-center p-8 text-center text-suave"><div className="flex flex-col items-center">{children}</div></main>;
}
