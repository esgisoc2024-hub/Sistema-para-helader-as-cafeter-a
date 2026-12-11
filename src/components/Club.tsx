"use client";
// Club del local en la carta QR (invitación, alta y tarjeta) y la tarjeta de sellos que se ve con el link del socio.
// Los colores salen de --color-frutilla, que la carta y /club/<token> reemplazan por el color del local.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { mensajeError } from "@/lib/formato";
import { claveTarjeta, fechaPromo, type ClubMesa, type Tarjeta } from "@/lib/club";
import { MESES } from "@/lib/clientes";
import { Hoja } from "@/components/ElegirOpciones";

export function TarjetaSellos({ t }: { t: Tarjeta }) {
  const casillas = Array.from({ length: t.sellos_meta }, (_, i) => i + 1);
  const llenos = Math.min(t.sellos, t.sellos_meta);
  const faltan = t.sellos_meta - t.sellos;
  return (
    <div className="space-y-3">
      <div className="rounded-3xl bg-frutilla p-5 text-white shadow-[0_6px_24px_-12px_rgba(46,31,28,0.45)]">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-extrabold">{t.titulo}</p>
          <p className="shrink-0 text-sm opacity-90">{llenos} de {t.sellos_meta}</p>
        </div>
        <ol aria-label={`${llenos} sellos de ${t.sellos_meta}`} className="mt-4 grid grid-cols-5 gap-2.5">
          {casillas.map((n) => {
            const lleno = n <= llenos;
            return (
              <li key={n} aria-hidden
                className={`grid aspect-square place-items-center rounded-full border-2 border-dashed text-sm font-extrabold ${
                  lleno ? "border-white bg-white text-frutilla" : "border-white/60 text-white/85"}`}>
                {n === t.sellos_meta ? (lleno ? "★" : "🎁") : lleno ? "✓" : n}
              </li>
            );
          })}
        </ol>
        <p className="mt-4 text-sm opacity-95">
          {faltan <= 0 ? "¡Completaste la tarjeta!" : faltan === 1 ? `Te falta 1 visita para: ${t.premio}.` : `Te faltan ${faltan} visitas para: ${t.premio}.`}
        </p>
      </div>
      {t.codigo_premio && (
        <div className="tarjeta border-2 !border-menta p-4">
          <p className="font-extrabold text-menta">Tu premio: {t.premio}</p>
          <p className="mt-1 text-sm">Mostrale este código al personal:</p>
          <p className="mt-2 inline-block rounded-xl border-2 border-dashed border-menta px-4 py-2 text-xl font-extrabold tracking-widest">{t.codigo_premio}</p>
        </div>
      )}
      {t.promo && (
        <div className="tarjeta p-4">
          <p className="font-extrabold">{t.promo.texto}</p>
          <p className="mt-1 text-sm text-suave">Código <b className="text-tinta">{t.promo.codigo}</b> · válido hasta {fechaPromo(t.promo.vence)}</p>
        </div>
      )}
    </div>
  );
}

/** Banner del club arriba de la carta, alta y sello después de cada pedido. */
export function ClubEnMesa({ codigo, sello }: { codigo: string; sello: number }) {
  const [club, setClub] = useState<ClubMesa | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [tarjeta, setTarjeta] = useState<Tarjeta | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    supabase().rpc("club_de_mesa", { p_codigo: codigo }).then(({ data }) => {
      const c = data as ClubMesa | null;
      setClub(c);
      if (c) { try { setToken(localStorage.getItem(claveTarjeta(c.clave))); } catch {} }
    });
  }, [codigo]);

  const cargarTarjeta = useCallback(async (t: string) => {
    const { data } = await supabase().rpc("club_tarjeta", { p_token: t });
    if (data) setTarjeta(data as Tarjeta);
  }, []);
  useEffect(() => { if (token) cargarTarjeta(token); }, [token, cargarTarjeta]);

  // Después de cada pedido de la mesa: un sello por día.
  useEffect(() => {
    if (!token || sello === 0) return;
    supabase().rpc("club_visita", { p_token: token, p_codigo: codigo }).then(({ data }) => {
      if (!data) return;
      const t = data as Tarjeta;
      setTarjeta(t);
      if (t.sumado) { setAviso(`¡Sumaste un sello! Tenés ${t.sellos} de ${t.sellos_meta}.`); setTimeout(() => setAviso(""), 4500); }
    });
  }, [sello, token, codigo]);

  if (!club) return null;

  return (
    <>
      {tarjeta ? (
        <button onClick={() => setAbierto(true)}
          className="tarjeta flex w-full items-center gap-3 p-3 text-left transition active:scale-[0.98]">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-frutilla text-sm font-extrabold text-white">
            {Math.min(tarjeta.sellos, tarjeta.sellos_meta)}/{tarjeta.sellos_meta}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-extrabold">{club.titulo}</span>
            <span className="block text-sm text-suave">{tarjeta.codigo_premio ? "¡Tenés un premio para canjear!" : "Ver mi tarjeta de sellos"}</span>
          </span>
        </button>
      ) : (
        <div className="tarjeta border-2 !border-frutilla p-4">
          <p className="text-xs font-extrabold uppercase tracking-wider text-frutilla">{club.titulo}</p>
          <p className="mt-1 font-titulo text-2xl leading-tight">Premio: {club.premio}</p>
          <p className="mt-1 text-sm text-suave">{club.beneficio}</p>
          <button onClick={() => setAbierto(true)} className="btn-primario mt-3 w-full">Sumarme al club</button>
        </div>
      )}
      {aviso && (
        <div role="status" className="fixed inset-x-4 top-4 z-50 mx-auto max-w-md animate-bajar rounded-full bg-menta px-4 py-3 text-center font-extrabold text-white shadow-lg">{aviso}</div>
      )}
      {abierto && (
        <Hoja titulo={club.titulo} onCerrar={() => setAbierto(false)}>
          {tarjeta && token ? (
            <div className="space-y-3">
              <p className="font-titulo text-2xl">¡Hola, {tarjeta.nombre.split(" ")[0]}!</p>
              <TarjetaSellos t={tarjeta} />
              <p className="text-center text-xs text-suave">Sumás un sello por día cuando pedís desde la mesa.</p>
              <Link href={`/club/${token}`} className="btn-secundario w-full">Abrir mi tarjeta (guardala en favoritos)</Link>
            </div>
          ) : (
            <Alta codigo={codigo} club={club} onListo={(t) => {
              try { localStorage.setItem(claveTarjeta(club.clave), t); } catch {}
              setToken(t);
            }} />
          )}
        </Hoja>
      )}
    </>
  );
}

function Alta({ codigo, club, onListo }: { codigo: string; club: ClubMesa; onListo: (token: string) => void }) {
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [acepta, setAcepta] = useState(true);
  const [dia, setDia] = useState("");
  const [mes, setMes] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const puede = nombre.trim() && (telefono.trim() || email.trim());

  async function sumarme(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true); setError("");
    const { data, error } = await supabase().rpc("club_unirse", {
      p_codigo: codigo, p_nombre: nombre.trim(), p_telefono: telefono.trim() || null, p_email: email.trim() || null, p_acepta: acepta,
      p_cumple_dia: dia && mes ? Number(dia) : null, p_cumple_mes: dia && mes ? Number(mes) : null,
    });
    setEnviando(false);
    if (error) return setError(mensajeError(error));
    onListo(data as string);
  }

  return (
    <form onSubmit={sumarme} className="space-y-3">
      <p className="text-sm text-suave">{club.beneficio}</p>
      <label className="block"><span className="etiqueta">Tu nombre</span>
        <input className="campo" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} autoComplete="given-name" required />
      </label>
      <label className="block"><span className="etiqueta">WhatsApp</span>
        <input className="campo" value={telefono} onChange={(e) => setTelefono(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="11 2345 6789" />
      </label>
      <label className="block"><span className="etiqueta">Email</span>
        <input className="campo" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={120} />
      </label>
      <p className="text-xs text-suave">Con el WhatsApp o el email alcanza.</p>
      <fieldset>
        <legend className="etiqueta">Tu cumpleaños (opcional, para saludarte)</legend>
        <div className="grid grid-cols-2 gap-3">
          <select className="campo" aria-label="Día" value={dia} onChange={(e) => setDia(e.target.value)}>
            <option value="">Día</option>
            {Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
          </select>
          <select className="campo" aria-label="Mes" value={mes} onChange={(e) => setMes(e.target.value)}>
            <option value="">Mes</option>
            {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        </div>
      </fieldset>
      <label className="flex items-start gap-3 text-sm text-suave">
        <input type="checkbox" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-frutilla)]" />
        <span>Acepto recibir promos de {club.negocio} por WhatsApp y email. Me puedo dar de baja cuando quiera.</span>
      </label>
      {error && <p role="alert" className="rounded-2xl bg-rubor p-3 text-sm text-frutilla-osc">{error}</p>}
      <button disabled={!puede || enviando} className="btn-primario w-full">{enviando ? "Creando…" : "Crear mi tarjeta"}</button>
    </form>
  );
}
