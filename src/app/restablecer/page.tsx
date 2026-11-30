"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Fondo } from "@/components/Fondo";
import { supabase } from "@/lib/supabase";
import { mensajeError } from "@/lib/formato";

// Llega desde el enlace del email de "Olvidé mi contraseña". Supabase abre la sesión con el código del enlace
// y acá el dueño elige la contraseña nueva.
export default function Restablecer() {
  const router = useRouter();
  const [estado, setEstado] = useState<"verificando" | "listo" | "vencido">("verificando");
  const [clave, setClave] = useState("");
  const [repetir, setRepetir] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    const sb = supabase();
    const { data: sub } = sb.auth.onAuthStateChange((evento, sesion) => {
      if (evento === "PASSWORD_RECOVERY" || (sesion && evento === "SIGNED_IN")) setEstado("listo");
    });
    sb.auth.getSession().then(({ data }) => { if (data.session) setEstado("listo"); });
    // Si en unos segundos no hay sesión, el enlace venció o ya se usó.
    const t = setTimeout(() => setEstado((e) => (e === "verificando" ? "vencido" : e)), 6000);
    return () => { sub.subscription.unsubscribe(); clearTimeout(t); };
  }, []);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (clave.length < 6) return setError("La contraseña tiene que tener al menos 6 caracteres.");
    if (clave !== repetir) return setError("Las dos contraseñas no coinciden.");
    setGuardando(true);
    const { error } = await supabase().auth.updateUser({ password: clave });
    setGuardando(false);
    if (error) return setError(mensajeError(error));
    router.replace("/panel");
  }

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-8">
      <Fondo />
      <div className="tarjeta w-full max-w-sm p-6">
        <Link href="/" className="text-sm font-semibold text-frutilla">Mesa Match</Link>
        <h1 className="mt-1 font-titulo text-2xl">Contraseña nueva</h1>

        {estado === "verificando" && <p className="mt-4 text-suave">Verificando el enlace…</p>}

        {estado === "vencido" && (
          <>
            <p className="mt-4 text-suave">Este enlace venció o ya se usó. Pedí uno nuevo desde el ingreso.</p>
            <Link href="/login" className="btn-primario mt-5 w-full">Ir al ingreso</Link>
          </>
        )}

        {estado === "listo" && (
          <form onSubmit={guardar}>
            <label className="etiqueta mt-5" htmlFor="clave">Contraseña nueva</label>
            <input id="clave" type="password" required minLength={6} autoComplete="new-password" className="campo"
              value={clave} onChange={(e) => setClave(e.target.value)} />
            <label className="etiqueta mt-3" htmlFor="repetir">Repetila</label>
            <input id="repetir" type="password" required minLength={6} autoComplete="new-password" className="campo"
              value={repetir} onChange={(e) => setRepetir(e.target.value)} />
            {error && <p role="alert" className="mt-3 text-sm text-frutilla-osc">{error}</p>}
            <button className="btn-primario mt-5 w-full" disabled={guardando}>{guardando ? "Guardando…" : "Guardar y entrar"}</button>
          </form>
        )}
      </div>
    </main>
  );
}
