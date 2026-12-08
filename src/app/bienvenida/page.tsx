"use client";

import { Fondo } from "@/components/Fondo";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { mensajeError } from "@/lib/formato";
import { MONEDA, medir, valorPlan } from "@/lib/medicion";
import { LISTA_RUBROS, RUBROS, esRubro, type Rubro } from "@/lib/rubros";

export default function Bienvenida() {
  const router = useRouter();
  const [modo, setModo] = useState<"crear" | "unirse">("crear");
  const [miNombre, setMiNombre] = useState("");
  const [negocio, setNegocio] = useState("");
  const [codigo, setCodigo] = useState("");
  const [conDemo, setConDemo] = useState(true);
  const [rubro, setRubro] = useState<Rubro>("heladeria");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const [preparando, setPreparando] = useState(true);

  // Si se registró desde /registro, sus datos vienen en la cuenta: se arma el local solo al confirmar el email.
  useEffect(() => {
    (async () => {
      const sb = supabase();
      const { data } = await sb.auth.getUser();
      const m = (data.user?.user_metadata ?? {}) as { nombre?: string; negocio?: string; telefono?: string; plan?: string; con_demo?: boolean; rubro?: string };
      if (!data.user) { router.replace("/login"); return; }
      if (m.negocio && m.nombre) {
        const { error } = await sb.rpc("crear_negocio", {
          p_nombre: m.negocio, p_mi_nombre: m.nombre, p_con_demo: m.con_demo !== false, p_telefono: m.telefono ?? null, p_plan_solicitado: m.plan ?? null, p_rubro: m.rubro ?? null,
        });
        if (!error) {
          const { data: cfg } = await sb.rpc("config_publica");
          medir("trial_iniciado", { plan: m.plan ?? "basico", rubro: m.rubro ?? null, value: valorPlan(m.plan, cfg?.precios), currency: MONEDA });
        }
        if (!error || error.message.includes("ya_tiene_negocio")) { window.location.href = "/panel"; return; }
        setMiNombre(m.nombre); setNegocio(m.negocio); if (esRubro(m.rubro)) setRubro(m.rubro);
        setError(mensajeError(error));
      }
      setPreparando(false);
    })();
  }, [router]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setCargando(true);
    const sb = supabase();
    const { data, error } = modo === "crear"
      ? await sb.rpc("crear_negocio", { p_nombre: negocio, p_mi_nombre: miNombre, p_con_demo: conDemo, p_rubro: rubro })
      : await sb.rpc("unirse_a_negocio", { p_codigo: codigo, p_mi_nombre: miNombre });
    setCargando(false);
    if (error) return setError(mensajeError(error));
    // Con un código que no existe, la base responde sin dato (no con error) para poder contar los intentos y frenar al que prueba códigos.
    if (modo === "unirse" && !data) return setError(mensajeError({ message: "codigo_invalido" }));
    if (modo === "crear") {
      const { data: cfg } = await sb.rpc("config_publica");
      medir("trial_iniciado", { plan: "basico", rubro, value: valorPlan("basico", cfg?.precios), currency: MONEDA });
    }
    window.location.href = "/panel";
  }

  if (preparando) return <main className="grid min-h-dvh place-items-center text-suave">Preparando tu local…</main>;

  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <Fondo />
      <form onSubmit={enviar} className="tarjeta w-full max-w-md p-6">
        <h1 className="font-titulo text-2xl">Bienvenido</h1>
        <div className="mt-4 grid grid-cols-2 gap-1 rounded-full bg-borde/60 p-1 text-sm font-semibold">
          <button type="button" onClick={() => setModo("crear")} className={`rounded-full py-2 ${modo === "crear" ? "bg-papel" : "text-suave"}`}>Soy el dueño</button>
          <button type="button" onClick={() => setModo("unirse")} className={`rounded-full py-2 ${modo === "unirse" ? "bg-papel" : "text-suave"}`}>Soy del equipo</button>
        </div>
        <label className="etiqueta mt-5" htmlFor="nombre">Tu nombre</label>
        <input id="nombre" required className="campo" value={miNombre} onChange={(e) => setMiNombre(e.target.value)} />
        {modo === "crear" ? (
          <>
            <label className="etiqueta mt-3" htmlFor="negocio">Nombre del local</label>
            <input id="negocio" required maxLength={80} className="campo" value={negocio} onChange={(e) => setNegocio(e.target.value)} />
            <label className="etiqueta mt-3" htmlFor="rubro">Tipo de local</label>
            <select id="rubro" className="campo" value={rubro} onChange={(e) => setRubro(e.target.value as Rubro)}>
              {LISTA_RUBROS.map((r) => <option key={r} value={r}>{RUBROS[r].emoji} {RUBROS[r].nombre}</option>)}
            </select>
            <label className="mt-4 flex items-start gap-3 text-sm">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-frutilla" checked={conDemo} onChange={(e) => setConDemo(e.target.checked)} />
              <span>Cargar una carta de ejemplo y 8 mesas para probar ya (después se edita o borra).</span>
            </label>
          </>
        ) : (
          <>
            <label className="etiqueta mt-3" htmlFor="codigo">Código del equipo</label>
            <input id="codigo" required className="campo uppercase tracking-widest" value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Te lo pasa el dueño" />
          </>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-frutilla-osc">{error}</p>}
        <button className="btn-primario mt-5 w-full" disabled={cargando}>{cargando ? "Un momento…" : "Continuar"}</button>
        <button type="button" className="mt-3 w-full text-sm text-suave underline" onClick={async () => { await supabase().auth.signOut(); router.replace("/login"); }}>Salir</button>
      </form>
    </main>
  );
}
