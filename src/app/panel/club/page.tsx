"use client";
// Club del local (plan Mesa Match PRO): socios, tarjeta de sellos, promos para que vuelvan y validación de cupones.
// Usa el color del local. Mientras el dueño no guarda, se ve el ejemplo de su rubro.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { usePanel } from "@/components/PanelContexto";
import { TarjetaSellos } from "@/components/Club";
import { supabase } from "@/lib/supabase";
import { estiloMarca } from "@/lib/color";
import { mensajeError } from "@/lib/formato";
import { infoRubro } from "@/lib/rubros";
import {
  completarMensaje, diasSinVenir, enlaceWhatsapp, haceDias, type ClubConfig, type ClubPanel, type Socio,
} from "@/lib/club";

const INCLUYE = [
  ["Tarjeta de sellos", "Tus clientes suman un sello cada vez que piden desde el QR."],
  ["Clientes que no vuelven", "Ves quién no viene hace días."],
  ["Promos por WhatsApp y email", "Les escribís con tu oferta para que vuelvan."],
  ["Cupones en caja", "Validás los códigos y ves cuántos volvieron."],
];

export default function Club() {
  const { negocio, usuario, suscripcion } = usePanel();
  const premium = (suscripcion?.plan_vigente ?? negocio.plan) === "premium";
  const estilo = estiloMarca(negocio.color);

  if (usuario.rol !== "duenio") return <p className="tarjeta p-6 text-center text-suave">Esta sección es solo para el dueño del local.</p>;
  if (!premium) {
    return (
      <section className="tarjeta mx-auto max-w-2xl p-6" style={estilo}>
        <p className="text-4xl" aria-hidden>🔒</p>
        <h1 className="mt-2 font-titulo text-3xl">Club del local</h1>
        <p className="mt-1 text-suave">Disponible en el plan Mesa Match PRO. Hacé que tus clientes vuelvan.</p>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {INCLUYE.map(([t, d]) => (
            <li key={t} className="rounded-2xl bg-crema/80 p-3"><p className="font-extrabold">{t}</p><p className="text-sm text-suave">{d}</p></li>
          ))}
        </ul>
        <Link href="/panel/suscripcion" className="btn-primario mt-5 inline-block">Pasarme a Mesa Match PRO</Link>
      </section>
    );
  }
  return <div style={estilo}><ClubPremium /></div>;
}

function ClubPremium() {
  const { negocio } = usePanel();
  const [panel, setPanel] = useState<ClubPanel | null>(null);
  const [c, setC] = useState<ClubConfig | null>(null);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [guardadoOk, setGuardadoOk] = useState(false);

  const cargar = useCallback(async () => {
    const { data, error } = await supabase().rpc("club_panel");
    if (error) return setError(mensajeError(error));
    const p = data as ClubPanel;
    setPanel(p);
    setC((actual) => actual ?? p.config);
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  async function guardar() {
    if (!c) return;
    setGuardando(true); setError(""); setGuardadoOk(false);
    const { error } = await supabase().rpc("club_guardar", { p: c });
    setGuardando(false);
    if (error) return setError(mensajeError(error));
    setGuardadoOk(true);
    cargar();
  }

  if (!panel || !c) return error ? <p role="alert" className="rounded-2xl bg-rubor p-3 text-sm text-frutilla-osc">{error}</p> : <p className="text-suave">Cargando…</p>;
  const cambiar = <K extends keyof ClubConfig>(k: K, v: ClubConfig[K]) => { setC({ ...c, [k]: v }); setGuardadoOk(false); };
  const inactivos = panel.socios.filter((s) => diasSinVenir(s) >= panel.config.dias_inactivo).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-titulo text-3xl">Club del local</h1>
        <span className="rounded-full bg-choco px-3 py-1 text-xs font-extrabold text-white">PRO</span>
        <label className="ml-auto flex items-center gap-2 text-sm font-bold">
          <input type="checkbox" checked={c.activo} onChange={(e) => cambiar("activo", e.target.checked)} className="h-5 w-5 accent-[var(--color-frutilla)]" />
          Club visible en la carta QR
        </label>
      </div>

      {!panel.guardado && (
        <p className="rounded-2xl border-2 border-dashed border-frutilla/60 bg-papel p-4 text-sm">
          <b>Te dejamos el club cargado con un ejemplo para {infoRubro(negocio.rubro).nombre.toLowerCase()}.</b> Ya aparece en tu carta QR.
          Cambiá el premio, la promo y los textos a tu gusto y tocá <b>Guardar cambios</b>.
        </p>
      )}
      {error && <p role="alert" className="rounded-2xl bg-rubor p-3 text-sm text-frutilla-osc">{error}</p>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Dato valor={panel.socios.length} texto="socios del club" />
        <Dato valor={inactivos} texto={`no vienen hace ${panel.config.dias_inactivo} días o más`} fuerte />
        <Dato valor={panel.volvieron_30d} texto="volvieron con un cupón (30 días)" />
        <Dato valor={panel.premios_30d} texto="premios canjeados (30 días)" />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_380px]">
        <Socios panel={panel} config={c} local={negocio.nombre} onCambio={cargar} />
        <div className="space-y-6">
          <Promo c={c} cambiar={cambiar} local={negocio.nombre} guardado={panel.guardado} />
          <Validar onCanje={cargar} />
        </div>
      </div>

      <section className="tarjeta grid gap-6 p-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-3">
          <h2 className="text-lg font-extrabold">Tarjeta de sellos</h2>
          <label className="block"><span className="etiqueta">Nombre del club</span>
            <input className="campo" value={c.titulo} maxLength={80} onChange={(e) => cambiar("titulo", e.target.value)} /></label>
          <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
            <label className="block"><span className="etiqueta">Sellos para el premio</span>
              <input className="campo" type="number" min={3} max={30} value={c.sellos_meta}
                onChange={(e) => cambiar("sellos_meta", Math.max(3, Math.min(30, Number(e.target.value) || 3)))} /></label>
            <label className="block"><span className="etiqueta">Premio</span>
              <input className="campo" value={c.premio} maxLength={80} onChange={(e) => cambiar("premio", e.target.value)} /></label>
          </div>
          <label className="block"><span className="etiqueta">Texto de la invitación en la carta</span>
            <textarea className="campo" rows={2} value={c.beneficio} maxLength={200} onChange={(e) => cambiar("beneficio", e.target.value)} /></label>
          <p className="text-sm text-suave">El cliente suma un sello por día cuando pide desde el QR de la mesa. Cuando completa la tarjeta, le aparece un código <b>PREMIO-…</b> que validás abajo de la promo.</p>
        </div>
        <div>
          <p className="etiqueta">Así la ve el cliente</p>
          <TarjetaSellos t={{
            negocio: negocio.nombre, logo_url: null, color: negocio.color, activo: true, titulo: c.titulo, premio: c.premio,
            sellos_meta: c.sellos_meta, nombre: "Sofía", sellos: Math.min(3, c.sellos_meta - 1), visitas: 3, codigo_premio: null,
            promo: null, recibe_promos: true,
          }} />
        </div>
      </section>

      <div className="sticky bottom-4 z-10 flex justify-end">
        <button onClick={guardar} disabled={guardando} className="btn-primario shadow-lg">
          {guardando ? "Guardando…" : guardadoOk ? "Cambios guardados" : "Guardar cambios"}
        </button>
      </div>
    </div>
  );
}

function Dato({ valor, texto, fuerte }: { valor: number; texto: string; fuerte?: boolean }) {
  return (
    <div className="tarjeta p-4">
      <p className={`text-3xl font-extrabold ${fuerte ? "text-frutilla" : ""}`}>{valor}</p>
      <p className="text-sm text-suave">{texto}</p>
    </div>
  );
}

const FILTROS = [{ dias: 0, texto: "Todos" }, { dias: -1, texto: "" }, { dias: 30, texto: "30+ días sin venir" }];

function Socios({ panel, config, local, onCambio }: { panel: ClubPanel; config: ClubConfig; local: string; onCambio: () => void }) {
  const diasConfig = panel.config.dias_inactivo;
  const [filtro, setFiltro] = useState(diasConfig);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState("");
  const lista = useMemo(() => panel.socios.filter((s) => diasSinVenir(s) >= filtro), [panel.socios, filtro]);
  const conEmail = lista.filter((s) => s.email && s.recibe_promos).length;
  const filtros = FILTROS.map((f) => (f.dias === -1 ? { dias: diasConfig, texto: `${diasConfig}+ días sin venir` } : f))
    .filter((f, i, a) => a.findIndex((x) => x.dias === f.dias) === i);

  async function mandarEmails() {
    setEnviando(true); setResultado("");
    const { data, error } = await supabase().functions.invoke("club", { body: { dias: filtro } });
    setEnviando(false);
    if (error || data?.error) {
      const motivo = data?.error ?? "";
      setResultado(motivo === "resend_sin_configurar" ? "Los emails todavía no están activados en Mesa Match. Escribinos para activarlos."
        : "No se pudieron mandar los emails. Probá de nuevo en un rato.");
      return;
    }
    setResultado(data.elegidos === 0
      ? "No hay a quién mandarle: ya recibieron una promo en los últimos 3 días o no tienen email."
      : `Listo: salieron ${data.enviados} emails.`);
    onCambio();
  }

  async function anotar(s: Socio) {
    await supabase().rpc("club_anotar_envio", { p_socio: s.id });
    onCambio();
  }

  return (
    <section className="tarjeta min-w-0 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-2 text-lg font-extrabold">Socios</h2>
        {filtros.map((f) => (
          <button key={f.dias} onClick={() => { setFiltro(f.dias); setResultado(""); }}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-bold ${filtro === f.dias ? "border-tinta bg-tinta text-white" : "border-borde bg-papel"}`}>
            {f.texto}
          </button>
        ))}
      </div>

      {panel.socios.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-crema p-4 text-sm text-suave">
          Todavía no se sumó nadie. Tus clientes ven la invitación arriba de la carta cuando escanean el QR de la mesa.
        </p>
      ) : lista.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-crema p-4 text-sm text-suave">Nadie cumple este filtro. ¡Buena señal!</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead><tr className="text-left text-xs uppercase tracking-wide text-suave">
              <th className="py-2 pr-2 font-extrabold">Socio</th><th className="py-2 pr-2 font-extrabold">Sellos</th>
              <th className="py-2 pr-2 font-extrabold">Última visita</th><th className="py-2 font-extrabold">Mandar promo</th>
            </tr></thead>
            <tbody>
              {lista.map((s) => {
                const dias = diasSinVenir(s);
                const lejos = dias >= diasConfig;
                return (
                  <tr key={s.id} className="border-t border-borde">
                    <td className="py-2.5 pr-2">
                      <p className="font-bold">{s.nombre}</p>
                      <p className="text-xs text-suave">{[s.telefono, s.email].filter(Boolean).join(" · ")}</p>
                    </td>
                    <td className="py-2.5 pr-2 font-bold">{s.sellos}/{config.sellos_meta}</td>
                    <td className="py-2.5 pr-2">
                      <span className={`rounded-lg px-2 py-0.5 text-xs font-bold ${lejos ? "bg-rubor text-frutilla-osc" : "bg-menta/15 text-menta"}`}>
                        {s.ultima_visita ? haceDias(dias) : `se sumó ${haceDias(dias)}`}
                      </span>
                    </td>
                    <td className="py-2.5">
                      {!s.recibe_promos ? <span className="text-xs text-suave">No recibe promos</span> : (
                        <div className="flex flex-wrap items-center gap-2">
                          {s.telefono && (
                            <a href={enlaceWhatsapp(s, local, config)} target="_blank" rel="noopener noreferrer" onClick={() => anotar(s)}
                              className="rounded-lg bg-[#1f8a4c] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#18703d]">WhatsApp</a>
                          )}
                          {s.ultimo_envio_at && <span className="text-xs text-suave">Le escribiste {haceDias(diasSinVenir({ ultima_visita: s.ultimo_envio_at, creado_at: s.ultimo_envio_at }))}</span>}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {conEmail > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-borde pt-4">
          <button onClick={mandarEmails} disabled={enviando} className="btn-primario">
            {enviando ? "Mandando…" : conEmail === 1 ? "Mandar la promo por email a 1 socio" : `Mandar la promo por email a ${conEmail} socios`}
          </button>
          <p className="text-xs text-suave">Manda la promo guardada. A quien recibió una en los últimos 3 días no se le repite.</p>
        </div>
      )}
      {resultado && <p role="status" className="mt-3 text-sm font-bold">{resultado}</p>}
    </section>
  );
}

function Promo({ c, cambiar, local, guardado }: {
  c: ClubConfig; cambiar: <K extends keyof ClubConfig>(k: K, v: ClubConfig[K]) => void; local: string; guardado: boolean;
}) {
  const ejemplo = completarMensaje(c.promo_mensaje, "Sofía", local, c);
  return (
    <section className="tarjeta space-y-3 p-5">
      <h2 className="text-lg font-extrabold">Promo para que vuelvan</h2>
      <label className="block"><span className="etiqueta">Oferta</span>
        <input className="campo" value={c.promo} maxLength={120} onChange={(e) => cambiar("promo", e.target.value)} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block"><span className="etiqueta">Código</span>
          <input className="campo uppercase" value={c.promo_codigo} maxLength={20}
            onChange={(e) => cambiar("promo_codigo", e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))} /></label>
        <label className="block"><span className="etiqueta">Vence</span>
          <input className="campo" type="date" value={c.promo_vence ?? ""} onChange={(e) => cambiar("promo_vence", e.target.value || null)} /></label>
      </div>
      <label className="block"><span className="etiqueta">Mensaje</span>
        <textarea className="campo" rows={5} value={c.promo_mensaje} maxLength={600} onChange={(e) => cambiar("promo_mensaje", e.target.value)} /></label>
      <p className="text-xs text-suave">Se reemplazan solos: {"{nombre}"}, {"{local}"}, {"{codigo}"} y {"{vence}"}.</p>
      <div className="rounded-2xl bg-[#e7ddd3] p-3">
        <p className="mb-1 text-xs font-bold text-suave">Así le llega a Sofía</p>
        <p className="whitespace-pre-line rounded-xl rounded-tl-sm bg-white p-3 text-sm">{ejemplo}</p>
      </div>
      <label className="block"><span className="etiqueta">Considerar que no vuelve después de</span>
        <span className="flex items-center gap-2">
          <input className="campo w-24" type="number" min={3} max={180} value={c.dias_inactivo}
            onChange={(e) => cambiar("dias_inactivo", Math.max(3, Math.min(180, Number(e.target.value) || 15)))} />
          <span className="text-sm text-suave">días sin venir</span>
        </span>
      </label>
      <label className="flex items-start gap-3 text-sm font-bold">
        <input type="checkbox" checked={c.auto_email} onChange={(e) => cambiar("auto_email", e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-frutilla)]" />
        <span>Mandar el email solo, una vez, a quien cumpla {c.dias_inactivo} días sin venir</span>
      </label>
      {!guardado && <p className="text-xs text-suave">Es un ejemplo: guardalo (o cambialo) para usarlo.</p>}
    </section>
  );
}

function Validar({ onCanje }: { onCanje: () => void }) {
  const [codigo, setCodigo] = useState("");
  const [res, setRes] = useState<{ ok: boolean; texto: string } | null>(null);

  async function validar(e: React.FormEvent) {
    e.preventDefault();
    const { data, error } = await supabase().rpc("club_validar", { p_codigo: codigo });
    if (error) return setRes({ ok: false, texto: mensajeError(error) });
    const r = data as { ok: boolean; tipo?: string; texto?: string; nombre?: string; motivo?: string; sellos?: number; meta?: number };
    if (r.ok) {
      setRes({ ok: true, texto: r.tipo === "premio" ? `Premio de ${r.nombre}: ${r.texto}. Su tarjeta vuelve a empezar.` : `Cupón válido: ${r.texto}.` });
      setCodigo("");
      onCanje();
    } else {
      setRes({ ok: false, texto: r.motivo === "vencido" ? "Esa promo ya venció."
        : r.motivo === "incompleta" ? `A ${r.nombre} le faltan sellos (${r.sellos} de ${r.meta}).` : "Ese código no existe." });
    }
  }

  return (
    <form onSubmit={validar} className="tarjeta space-y-3 p-5">
      <h2 className="text-lg font-extrabold">Validar cupón en caja</h2>
      <div className="flex gap-2">
        <input className="campo uppercase" value={codigo} onChange={(e) => { setCodigo(e.target.value); setRes(null); }}
          aria-label="Código del cupón o del premio" placeholder="Ej.: VOLVE15 o PREMIO-…" />
        <button disabled={!codigo.trim()} className="btn-primario shrink-0">Validar</button>
      </div>
      {res && <p role="status" className={`text-sm font-bold ${res.ok ? "text-menta" : "text-frutilla-osc"}`}>{res.texto}</p>}
    </form>
  );
}
