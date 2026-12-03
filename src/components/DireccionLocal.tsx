"use client";
// Dirección propia del local (nombre-del-local.mesamatch.com): la ve el dueño y la puede cambiar.
import { useEffect, useState } from "react";
import { Check, Copy, Globe } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { mensajeError } from "@/lib/formato";
import { urlPublica } from "@/lib/url";
import { DOMINIO_BASE, SUBDOMINIOS_ACTIVOS, aSubdominio, subdominioValido, textoDireccion, urlDelLocal } from "@/lib/dominio";
import type { Negocio } from "@/lib/tipos";

export function DireccionLocal({ negocio }: { negocio: Negocio }) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(negocio.subdominio);
  const [libre, setLibre] = useState<boolean | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [copiado, setCopiado] = useState(false);

  const limpio = valor.replace(/-+$/, "");
  const cambio = limpio !== negocio.subdominio;
  const valido = subdominioValido(limpio);

  // Avisa si está libre mientras escribe (espera a que deje de tipear).
  useEffect(() => {
    setLibre(null);
    if (!editando || !cambio || !valido) return;
    const t = setTimeout(async () => {
      const { data } = await supabase().rpc("subdominio_disponible", { p_subdominio: limpio });
      setLibre(data === true);
    }, 400);
    return () => clearTimeout(t);
  }, [limpio, cambio, valido, editando]);

  if (!SUBDOMINIOS_ACTIVOS) return null;
  const url = urlDelLocal(negocio.subdominio, urlPublica());

  async function guardar() {
    setGuardando(true); setError("");
    const { data, error } = await supabase().rpc("cambiar_subdominio", { p_subdominio: limpio });
    if (error) { setGuardando(false); return setError(mensajeError(error)); }
    // El panel sigue en la dirección nueva.
    window.location.href = `${urlDelLocal(String(data), urlPublica())}/panel/local`;
  }

  async function copiar() {
    try { await navigator.clipboard.writeText(url); setCopiado(true); setTimeout(() => setCopiado(false), 2000); } catch {}
  }

  return (
    <section className="tarjeta p-5">
      <h2 className="flex items-center gap-2 font-titulo text-xl"><Globe aria-hidden size={20} /> Dirección de tu local</h2>
      <p className="mt-1 text-sm text-suave">Tu carta, tus QR y el panel de tu equipo están en esta dirección.</p>

      {!editando ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <a href={url} target="_blank" className="min-w-0 break-all rounded-full bg-crema px-4 py-2 font-mono text-sm font-bold">{textoDireccion(negocio.subdominio)}</a>
          <button className="btn-secundario px-3 py-2 text-sm" onClick={copiar}>
            {copiado ? <Check aria-hidden size={16} /> : <Copy aria-hidden size={16} />} {copiado ? "Copiada" : "Copiar"}
          </button>
          <button className="text-sm text-frutilla underline" onClick={() => { setValor(negocio.subdominio); setEditando(true); }}>Cambiar</button>
        </div>
      ) : (
        <div className="mt-4">
          <label className="etiqueta" htmlFor="dir-local">Nueva dirección</label>
          <div className="flex items-center rounded-2xl border border-borde bg-papel focus-within:ring-2 focus-within:ring-frutilla">
            <input id="dir-local" className="min-w-0 flex-1 bg-transparent px-4 py-3 font-mono" style={{ outline: "none" }} maxLength={30} autoFocus
              value={valor} onChange={(e) => setValor(aSubdominio(e.target.value))} aria-describedby="dir-ayuda" />
            <span className="shrink-0 pr-4 font-mono text-sm text-suave">.{DOMINIO_BASE}</span>
          </div>
          <p id="dir-ayuda" className="mt-1 text-xs" role="status">
            {!cambio ? <span className="text-suave">Es la que tenés ahora.</span>
              : !valido ? <span className="text-frutilla-osc">Entre 3 y 30 letras, números o guiones.</span>
              : libre === null ? <span className="text-suave">Fijándonos si está libre…</span>
              : libre ? <span className="font-bold text-menta">¡Está libre!</span>
              : <span className="text-frutilla-osc">Ya la usa otro local.</span>}
          </p>
          <p className="mt-2 text-xs text-suave">Los QR que ya imprimiste siguen andando. Al equipo le conviene entrar por la dirección nueva.</p>
          <div className="mt-3 flex gap-2">
            <button className="btn-primario" disabled={!cambio || !valido || libre !== true || guardando} onClick={guardar}>
              {guardando ? "Guardando…" : "Guardar"}
            </button>
            <button className="btn-secundario" onClick={() => { setEditando(false); setError(""); }}>Cancelar</button>
          </div>
          {error && <p role="alert" className="mt-2 text-sm text-frutilla-osc">{error}</p>}
        </div>
      )}
    </section>
  );
}
