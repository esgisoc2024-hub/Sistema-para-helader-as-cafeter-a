"use client";
// Mi cuenta: datos del dueño y del local, "Recomendá Mesa Match" (código, link y a quién recomendó)
// y "Tu equipo de marketing" con EMUNÁ (sitio web, publicidad, branding y redes con descuento).
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Gift, Globe, Megaphone, MessageCircle, Palette, Smartphone } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { usePanel } from "@/components/PanelContexto";
import { fechaCorta, mensajeError } from "@/lib/formato";
import { numeroWhatsapp } from "@/lib/club";
import { NOMBRE_PLAN } from "@/lib/suscripcion";
import type { DatosCobro } from "@/lib/cobro";
import {
  PORCENTAJE_EMUNA, PORCENTAJE_NUEVO, PORCENTAJE_RECOMIENDA, enlaceRecomendacion, textoRecomendacion, type MiRecomendacion,
} from "@/lib/recomendaciones";

export default function MiCuenta() {
  const { usuario, negocio, suscripcion } = usePanel();
  const [email, setEmail] = useState("");
  const [r, setR] = useState<MiRecomendacion | null>(null);
  const [contacto, setContacto] = useState("");
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState("");
  const [listo, setListo] = useState("");
  const [copiado, setCopiado] = useState("");

  const cargar = useCallback(() => {
    supabase().rpc("mi_recomendacion").then(({ data }) => data && setR(data as MiRecomendacion));
  }, []);
  useEffect(() => {
    supabase().auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ""));
    supabase().rpc("datos_cobro").then(({ data }) => data && setContacto((data as DatosCobro).comprobante_whatsapp ?? ""));
    cargar();
  }, [cargar]);

  const copiar = async (texto: string, que: string) => {
    try { await navigator.clipboard.writeText(texto); setCopiado(que); setTimeout(() => setCopiado(""), 2000); } catch { /* sin permiso */ }
  };
  async function cargarCodigo(e: React.FormEvent) {
    e.preventDefault(); setError(""); setListo("");
    const { data, error } = await supabase().rpc("usar_codigo_recomendacion", { p_codigo: codigo.trim() });
    if (error) return setError(mensajeError(error));
    setListo(`Listo: te recomendó ${(data as { local: string }).local}. Tenés ${PORCENTAJE_NUEVO}% off en tu primer pago.`);
    setCodigo(""); cargar();
  }

  if (usuario.rol !== "duenio") return <p className="tarjeta p-6 text-center text-suave">Esta sección es solo para el dueño del local.</p>;
  const plan = NOMBRE_PLAN[suscripcion?.plan_vigente ?? negocio.plan];
  const link = r ? enlaceRecomendacion(r.codigo) : "";
  const mensaje = r ? textoRecomendacion(negocio.nombre, r.codigo) : "";
  const emuna = `Hola! Tengo el local ${negocio.nombre} en Mesa Match y quiero consultar por los servicios de marketing de EMUNÁ con el ${PORCENTAJE_EMUNA}% de descuento.`;

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-extrabold">Mi cuenta</h1>

      <section className="tarjeta mt-5 p-5" aria-labelledby="datos">
        <h2 id="datos" className="text-lg font-extrabold">Tus datos</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <Dato titulo="Nombre" valor={usuario.nombre} />
          <Dato titulo="Email" valor={email || "…"} />
          <Dato titulo="Local" valor={negocio.nombre} />
          <Dato titulo="Plan" valor={<>{plan} · <Link href="/panel/suscripcion" className="text-frutilla-osc underline">ver mi plan</Link></>} />
        </dl>
        <p className="mt-3 text-sm text-suave">Para cambiar el nombre, el logo o los colores del local entrá a <Link href="/panel/local" className="underline">Local y QR</Link>.</p>
      </section>

      <section id="recomenda" className="tarjeta mt-5 scroll-mt-20 p-5" aria-labelledby="t-recomenda">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-frutilla/10 text-frutilla"><Gift aria-hidden size={20} /></span>
          <div>
            <h2 id="t-recomenda" className="text-lg font-extrabold">Recomendá Mesa Match</h2>
            <p className="mt-1 text-suave">
              Por cada local que se sume con tu código y pague su primer mes, te devolvemos el <b className="text-tinta">{PORCENTAJE_RECOMIENDA}%</b> de un pago tuyo.
              El local nuevo tiene <b className="text-tinta">{PORCENTAJE_NUEVO}% off</b> en su primer pago.
            </p>
          </div>
        </div>

        {!r ? <p className="mt-4 text-suave">Cargando…</p> : (
          <>
            <div className="mt-4 grid gap-3 sm:grid-cols-[auto_1fr]">
              <div className="rounded-2xl border border-borde p-4 text-center">
                <p className="text-xs font-bold uppercase tracking-wide text-suave">Tu código</p>
                <p className="mt-1 font-mono text-2xl font-extrabold tracking-widest">{r.codigo}</p>
                <button type="button" onClick={() => copiar(r.codigo, "codigo")} className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-frutilla-osc">
                  {copiado === "codigo" ? <Check size={14} /> : <Copy size={14} />} {copiado === "codigo" ? "Copiado" : "Copiar"}
                </button>
              </div>
              <div className="rounded-2xl border border-borde p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-suave">Tu link para compartir</p>
                <p className="mt-1 break-all text-sm">{link}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a href={`https://wa.me/?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noreferrer" className="btn-primario px-4 py-2 text-sm">
                    <MessageCircle aria-hidden size={16} /> Compartir por WhatsApp
                  </a>
                  <button type="button" onClick={() => copiar(link, "link")} className="btn-secundario px-4 py-2 text-sm">
                    {copiado === "link" ? <Check size={16} /> : <Copy size={16} />} {copiado === "link" ? "Copiado" : "Copiar link"}
                  </button>
                </div>
              </div>
            </div>

            <h3 className="mt-5 font-extrabold">Locales que recomendaste</h3>
            {r.recomendados.length === 0
              ? <p className="mt-1 text-sm text-suave">Todavía ninguno. Cuando un local se registre con tu código lo vas a ver acá.</p>
              : (
                <ul className="mt-2 divide-y divide-borde rounded-2xl border border-borde">
                  {r.recomendados.map((x) => (
                    <li key={x.nombre + x.desde} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                      <span className="min-w-0 truncate font-bold">{x.nombre}</span>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-extrabold ${x.paga ? "bg-frutilla/10 text-frutilla-osc" : "bg-crema text-suave"}`}>
                        {x.paga ? `Ya paga · ganaste ${PORCENTAJE_RECOMIENDA}%` : `En prueba desde ${fechaCorta(x.desde)}`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            <p className="mt-2 text-xs text-suave">El descuento te llega como devolución en Mercado Pago sobre uno de tus pagos, después de que lo revisemos.</p>

            {r.recomendado_por && <p className="mt-4 text-sm">A tu local lo recomendó <b>{r.recomendado_por}</b>.</p>}
            {r.puede_cargar_codigo && (
              <form onSubmit={cargarCodigo} className="mt-5 rounded-2xl bg-crema/60 p-4">
                <label htmlFor="c-codigo" className="etiqueta">¿Te recomendó otro local? Cargá su código</label>
                <div className="flex gap-2">
                  <input id="c-codigo" value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} maxLength={12}
                    placeholder="MM1A2B3C" className="campo font-mono uppercase" />
                  <button className="btn-secundario shrink-0 px-4 py-2 text-sm" disabled={codigo.trim().length < 4}>Cargar</button>
                </div>
                <p className="mt-1 text-xs text-suave">Se puede cargar una sola vez, en el primer mes y antes de tu primer pago.</p>
              </form>
            )}
            {error && <p role="alert" className="mt-2 text-sm text-frutilla-osc">{error}</p>}
            {listo && <p role="status" className="mt-2 text-sm font-bold">{listo}</p>}
          </>
        )}
      </section>

      <section id="marketing" className="tarjeta mt-5 scroll-mt-20 p-5" aria-labelledby="t-marketing">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-frutilla/10 text-frutilla"><Megaphone aria-hidden size={20} /></span>
          <div className="min-w-0 flex-1">
            <h2 id="t-marketing" className="text-lg font-extrabold">Tu equipo de marketing con EMUNÁ · {PORCENTAJE_EMUNA}% off</h2>
            <p className="mt-1 text-suave">
              Que tu local se vea y se llene. Por ser cliente de Mesa Match tenés {PORCENTAJE_EMUNA}% de descuento con la agencia EMUNÁ.
            </p>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {SERVICIOS_EMUNA.map(({ icono: Icono, titulo, texto }) => (
                <li key={titulo} className="flex items-start gap-2.5 rounded-2xl border border-borde p-3">
                  <Icono aria-hidden size={18} className="mt-0.5 shrink-0 text-frutilla" />
                  <span className="text-sm"><b className="block">{titulo}</b><span className="text-suave">{texto}</span></span>
                </li>
              ))}
            </ul>
            {contacto && (
              <a href={`https://wa.me/${numeroWhatsapp(contacto)}?text=${encodeURIComponent(emuna)}`} target="_blank" rel="noreferrer"
                className="btn-primario mt-4 px-4 py-2 text-sm">
                <MessageCircle aria-hidden size={16} /> Quiero que me asesoren
              </a>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

const SERVICIOS_EMUNA = [
  { icono: Globe, titulo: "Sitio web", texto: "Tu propia página, con tu carta y tus reservas." },
  { icono: Megaphone, titulo: "Publicidad", texto: "Anuncios en Instagram y Facebook para tu zona." },
  { icono: Palette, titulo: "Branding", texto: "Logo, colores e imagen de tu marca." },
  { icono: Smartphone, titulo: "Redes sociales", texto: "Contenido y publicaciones para tu Instagram." },
];

function Dato({ titulo, valor }: { titulo: string; valor: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-bold uppercase tracking-wide text-suave">{titulo}</dt>
      <dd className="mt-0.5 truncate font-bold">{valor}</dd>
    </div>
  );
}
