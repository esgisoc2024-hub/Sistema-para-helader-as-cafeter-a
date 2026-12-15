"use client";
// Reservas (plan Mesa Match PRO). El cliente pide su reserva por WhatsApp desde la página pública del local;
// acá el personal anota las que confirma (WhatsApp, teléfono o en persona), les asigna mesa y marca si vinieron.
// La pestaña Ajustes (solo el dueño) prende la página pública y define días, horarios y personas.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BellRing, Check, CalendarDays, ChevronLeft, ChevronRight, Copy, ExternalLink, MessageCircle, Pencil, Plus, Trash2, X } from "lucide-react";
import { usePanel } from "@/components/PanelContexto";
import { supabase } from "@/lib/supabase";
import { estiloMarca } from "@/lib/color";
import { mensajeError } from "@/lib/formato";
import { urlPublica } from "@/lib/url";
import { etiquetaMesa } from "@/components/PlanoSalon";
import type { Mesa } from "@/lib/tipos";
import {
  CONFIG_INICIAL, DIAS_CORTOS, ESTADOS, ORIGENES, TEXTO_ESTADO, enlaceReservaWhatsapp, fechaAR, fechaLarga, horaAR, horariosDe, hoyAR, instante,
  mensajeConfirmacion, mensajeRecordatorio, ocupacionDe, ocupadasEn, sumarDias, urlReservas, type EstadoReserva, type OrigenReserva, type Reserva, type ReservasConfig,
} from "@/lib/reservas";

const INCLUYE = [
  ["Página para reservar", "Un link para Google, Instagram y tu sitio. El cliente elige día, hora y personas."],
  ["Llega a tu WhatsApp", "La reserva te entra como mensaje armado. Vos confirmás."],
  ["Agenda del día", "Anotás las reservas, ves cuántas personas vienen por horario y marcás quién vino."],
  ["Mesa reservada", "La mesa asignada aparece “Reservada” en el plano 30 minutos antes."],
];

export default function Reservas() {
  const { negocio, suscripcion } = usePanel();
  const premium = (suscripcion?.plan_vigente ?? negocio.plan) === "premium";
  const estilo = estiloMarca(negocio.color);
  if (!premium) {
    return (
      <section className="tarjeta mx-auto max-w-2xl p-6" style={estilo}>
        <p className="text-4xl" aria-hidden>🔒</p>
        <h1 className="mt-2 font-titulo text-3xl">Reservas</h1>
        <p className="mt-1 text-suave">Disponible en el plan Mesa Match PRO. Que tus clientes reserven desde el celular.</p>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {INCLUYE.map(([t, d]) => (
            <li key={t} className="rounded-2xl bg-crema/80 p-3"><p className="font-extrabold">{t}</p><p className="text-sm text-suave">{d}</p></li>
          ))}
        </ul>
        <Link href="/panel/suscripcion" className="btn-primario mt-5 inline-block">Pasarme a Mesa Match PRO</Link>
      </section>
    );
  }
  return <div style={estilo}><ReservasPremium /></div>;
}

function ReservasPremium() {
  const { negocio, usuario } = usePanel();
  const esDuenio = usuario.rol === "duenio";
  const [pestana, setPestana] = useState<"agenda" | "ajustes">("agenda");
  const [config, setConfig] = useState<ReservasConfig | null>(null);
  const [direccion, setDireccion] = useState<string | null>(null);

  const cargarConfig = useCallback(async () => {
    const sb = supabase();
    const [c, n] = await Promise.all([
      sb.from("reservas_config").select("*").maybeSingle(),
      sb.from("negocios").select("subdominio").eq("id", negocio.id).maybeSingle(),
    ]);
    setConfig((c.data as ReservasConfig | null) ?? { ...CONFIG_INICIAL, negocio_id: negocio.id });
    setDireccion((n.data as { subdominio?: string } | null)?.subdominio ?? null);
  }, [negocio.id]);
  useEffect(() => { cargarConfig(); }, [cargarConfig]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-titulo text-3xl">Reservas</h1>
        {config && (
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${config.activa ? "bg-frutilla/15 text-frutilla-osc" : "bg-borde text-suave"}`}>
            {config.activa ? "Página de reservas activa" : "Página de reservas apagada"}
          </span>
        )}
        {esDuenio && (
          <div role="tablist" className="ml-auto flex gap-1 rounded-full border border-borde bg-papel p-1 text-sm font-bold">
            {(["agenda", "ajustes"] as const).map((p) => (
              <button key={p} role="tab" aria-selected={pestana === p} onClick={() => setPestana(p)}
                className={`rounded-full px-4 py-1.5 ${pestana === p ? "bg-frutilla text-white" : "text-suave"}`}>
                {p === "agenda" ? "Agenda" : "Ajustes"}
              </button>
            ))}
          </div>
        )}
      </div>
      {pestana === "agenda" || !esDuenio
        ? <Agenda config={config} direccion={direccion} />
        : config && <Ajustes inicial={config} direccion={direccion} onGuardado={cargarConfig} />}
    </div>
  );
}

/* ───────── Agenda ───────── */

function Agenda({ config, direccion }: { config: ReservasConfig | null; direccion: string | null }) {
  const [fecha, setFecha] = useState(hoyAR());
  const { negocio } = usePanel();
  const [reservas, setReservas] = useState<Reserva[]>([]);
  const [mesas, setMesas] = useState<Mesa[]>([]);
  const [filtro, setFiltro] = useState<EstadoReserva | "todas">("todas");
  const [editando, setEditando] = useState<Reserva | "nueva" | null>(null);
  const [error, setError] = useState("");
  const hoy = hoyAR();

  const cargar = useCallback(async () => {
    const sb = supabase();
    const [r, m] = await Promise.all([
      sb.from("reservas").select("*").gte("inicio", instante(fecha, "00:00")).lt("inicio", instante(sumarDias(fecha, 1), "00:00")).order("inicio"),
      sb.from("mesas").select("*").eq("activa", true).order("numero"),
    ]);
    if (r.error) setError(mensajeError(r.error));
    setReservas((r.data ?? []) as Reserva[]);
    setMesas((m.data ?? []) as Mesa[]);
  }, [fecha]);
  useEffect(() => { cargar(); }, [cargar]);

  async function cambiar(r: Reserva, cambios: Partial<Reserva>) {
    setError("");
    const { error } = await supabase().from("reservas").update(cambios).eq("id", r.id);
    if (error) return setError(mensajeError(error));
    cargar();
  }

  const visibles = reservas.filter((r) => filtro === "todas" || r.estado === filtro);
  // Personas sentadas a cada hora de llegada: suma las reservas que se cruzan (cada una dura lo que dice Ajustes).
  const duracion = config?.duracion_min ?? 90;
  const ocupacion = ocupacionDe(reservas);
  const porHorario = [...new Set(ocupacion.map((o) => horaAR(o.inicio)))].sort()
    .map((h) => [h, ocupadasEn(fecha, h, ocupacion, duracion)] as const);
  const capacidad = config?.capacidad_turno ?? null;
  const puedeRecordar = fecha === hoy || fecha === sumarDias(hoy, 1);
  const avisar = (r: Reserva, campo: "confirmacion_enviada_at" | "recordatorio_enviado_at") => cambiar(r, { [campo]: new Date().toISOString() });
  const activas = reservas.filter((r) => r.estado === "confirmada" || r.estado === "pendiente" || r.estado === "asistio");
  const totalPersonas = activas.reduce((s, r) => s + r.personas, 0);
  const mesaDe = (id: string | null) => mesas.find((m) => m.id === id);

  return (
    <div className="space-y-4">
      {/* Fecha */}
      <div className="tarjeta flex flex-wrap items-center gap-2 p-3">
        <button aria-label="Día anterior" className="grid h-10 w-10 place-items-center rounded-xl border border-borde bg-papel" onClick={() => setFecha(sumarDias(fecha, -1))}><ChevronLeft size={18} /></button>
        <div className="min-w-0 flex-1 text-center sm:flex-none sm:px-2">
          <p className="font-titulo text-xl leading-tight">{fecha === hoy ? "Hoy" : fecha === sumarDias(hoy, 1) ? "Mañana" : fechaLarga(fecha)}</p>
          {(fecha === hoy || fecha === sumarDias(hoy, 1)) && <p className="text-xs text-suave">{fechaLarga(fecha)}</p>}
        </div>
        <button aria-label="Día siguiente" className="grid h-10 w-10 place-items-center rounded-xl border border-borde bg-papel" onClick={() => setFecha(sumarDias(fecha, 1))}><ChevronRight size={18} /></button>
        <label className="relative grid h-10 w-10 place-items-center rounded-xl border border-borde bg-papel" title="Elegir fecha">
          <CalendarDays size={18} aria-hidden />
          <input type="date" aria-label="Elegir fecha" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} className="absolute inset-0 opacity-0" />
        </label>
        {fecha !== hoy && <button className="text-sm font-bold text-frutilla-osc underline" onClick={() => setFecha(hoy)}>Ir a hoy</button>}
        <button className="btn-primario ml-auto px-4 py-2.5 text-sm" onClick={() => setEditando("nueva")}><Plus size={16} aria-hidden /> Cargar reserva</button>
      </div>

      {/* Resumen por horario */}
      <div className="grid gap-3 md:grid-cols-[220px_1fr]">
        <div className="tarjeta p-4">
          <p className="text-sm text-suave">Reservas del día</p>
          <p className="font-titulo text-3xl">{activas.length} <span className="text-base text-suave">· {totalPersonas} personas</span></p>
        </div>
        <div className="tarjeta p-4">
          <p className="mb-2 text-sm text-suave">Personas en el salón por horario{capacidad ? ` (capacidad ${capacidad})` : ""}</p>
          {porHorario.length === 0
            ? <p className="text-sm text-suave">Sin reservas este día.</p>
            : <div className="flex flex-wrap gap-2">
                {porHorario.map(([h, n]) => {
                  const lleno = capacidad ? n >= capacidad : false;
                  return (
                    <span key={h} className={`rounded-xl border px-3 py-1.5 text-sm ${lleno ? "border-frutilla bg-frutilla text-white" : "border-borde bg-papel"}`}
                      title={lleno ? "Llegaste a la capacidad del turno" : undefined}>
                      <b>{h}</b> · {n} {n === 1 ? "persona" : "personas"}{lleno && " · Lleno"}
                    </span>
                  );
                })}
              </div>}
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por estado">
        {[{ id: "todas" as const, texto: "Todas" }, ...ESTADOS].map((e) => {
          const n = e.id === "todas" ? reservas.length : reservas.filter((r) => r.estado === e.id).length;
          return (
            <button key={e.id} aria-pressed={filtro === e.id} onClick={() => setFiltro(e.id)}
              className={`rounded-full border px-3 py-1.5 text-sm font-bold ${filtro === e.id ? "border-frutilla bg-frutilla text-white" : "border-borde bg-papel text-tinta"}`}>
              {e.texto} <span className="opacity-70">{n}</span>
            </button>
          );
        })}
      </div>

      {error && <p role="alert" className="rounded-2xl bg-rubor p-3 text-sm text-frutilla-osc">{error}</p>}

      {/* Lista */}
      {visibles.length === 0 ? (
        <div className="tarjeta p-6 text-center text-suave">
          <p>{reservas.length === 0 ? "No hay reservas cargadas para este día." : "No hay reservas con ese estado."}</p>
          {reservas.length === 0 && !config?.activa && direccion && (
            <p className="mt-1 text-sm">Prendé la página de reservas en Ajustes para que tus clientes te escriban por WhatsApp.</p>
          )}
        </div>
      ) : (
        <ul className="space-y-2">
          {visibles.map((r) => {
            const mesa = mesaDe(r.mesa_id);
            const apagada = r.estado === "cancelada" || r.estado === "no_vino";
            return (
              <li key={r.id} className={`tarjeta flex flex-wrap items-center gap-3 p-4 ${apagada ? "opacity-60" : ""}`}>
                <div className="w-16 shrink-0 text-center">
                  <p className="font-titulo text-2xl leading-none">{horaAR(r.inicio)}</p>
                  <p className="mt-1 text-xs text-suave">{r.personas} pers.</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-extrabold">{r.nombre}
                    <span className={`ml-2 rounded-full px-2 py-0.5 align-middle text-[11px] font-bold ${r.estado === "confirmada" ? "bg-frutilla/15 text-frutilla-osc" : r.estado === "asistio" ? "bg-menta/15 text-menta" : "bg-borde text-suave"}`}>
                      {TEXTO_ESTADO[r.estado]}
                    </span>
                  </p>
                  <p className="truncate text-sm text-suave">
                    {[r.telefono, ORIGENES.find((o) => o.id === r.origen)?.texto].filter(Boolean).join(" · ")}
                  </p>
                  {r.notas && <p className="mt-0.5 text-sm">📝 {r.notas}</p>}
                </div>
                <select aria-label={`Mesa de ${r.nombre}`} className="campo w-auto py-2 text-sm" value={r.mesa_id ?? ""}
                  onChange={(e) => cambiar(r, { mesa_id: e.target.value || null })}>
                  <option value="">Sin mesa</option>
                  {mesas.map((m) => <option key={m.id} value={m.id}>{etiquetaMesa(m)}</option>)}
                </select>
                <div className="flex flex-wrap gap-1.5">
                  {r.estado === "confirmada" && <>
                    <button className="rounded-full border border-borde bg-papel px-3 py-1.5 text-sm font-bold" onClick={() => cambiar(r, { estado: "asistio" })}>Asistió</button>
                    <button className="rounded-full border border-borde bg-papel px-3 py-1.5 text-sm font-bold" onClick={() => cambiar(r, { estado: "no_vino" })}>No vino</button>
                  </>}
                  {r.estado !== "confirmada" && (
                    <button className="rounded-full border border-borde bg-papel px-3 py-1.5 text-sm font-bold" onClick={() => cambiar(r, { estado: "confirmada" })}>Volver a confirmada</button>
                  )}
                  <button aria-label={`Editar reserva de ${r.nombre}`} className="grid h-9 w-9 place-items-center rounded-full border border-borde bg-papel" onClick={() => setEditando(r)}><Pencil size={15} /></button>
                </div>
                {r.telefono && !apagada && (
                  <div className="flex w-full flex-wrap items-center gap-1.5 border-t border-borde pt-3">
                    {r.confirmacion_enviada_at
                      ? <span className="inline-flex items-center gap-1 rounded-full bg-menta/15 px-3 py-1.5 text-sm font-bold text-menta"><Check size={14} aria-hidden /> Confirmación enviada</span>
                      : <a href={enlaceReservaWhatsapp(r.telefono, mensajeConfirmacion(negocio.nombre, r))} target="_blank" rel="noopener noreferrer"
                          onClick={() => avisar(r, "confirmacion_enviada_at")}
                          className="inline-flex items-center gap-1.5 rounded-full bg-frutilla px-3 py-1.5 text-sm font-bold text-white">
                          <MessageCircle size={15} aria-hidden /> Confirmar por WhatsApp
                        </a>}
                    {puedeRecordar && (r.recordatorio_enviado_at
                      ? <span className="inline-flex items-center gap-1 rounded-full bg-menta/15 px-3 py-1.5 text-sm font-bold text-menta"><Check size={14} aria-hidden /> Recordatorio enviado</span>
                      : <a href={enlaceReservaWhatsapp(r.telefono, mensajeRecordatorio(negocio.nombre, r, hoy))} target="_blank" rel="noopener noreferrer"
                          onClick={() => avisar(r, "recordatorio_enviado_at")}
                          className="inline-flex items-center gap-1.5 rounded-full border border-frutilla bg-papel px-3 py-1.5 text-sm font-bold text-frutilla-osc">
                          <BellRing size={15} aria-hidden /> Recordar
                        </a>)}
                  </div>
                )}
                {mesa && <p className="w-full text-xs text-suave sm:hidden">Mesa: {etiquetaMesa(mesa)}</p>}
              </li>
            );
          })}
        </ul>
      )}

      {editando && (
        <FormReserva reserva={editando === "nueva" ? null : editando} fecha={fecha} mesas={mesas} config={config} reservasDelDia={reservas}
          onCerrar={() => setEditando(null)} onGuardado={() => { setEditando(null); cargar(); }} />
      )}
    </div>
  );
}

function FormReserva({ reserva, fecha, mesas, config, reservasDelDia, onCerrar, onGuardado }: {
  reserva: Reserva | null; fecha: string; mesas: Mesa[]; config: ReservasConfig | null; reservasDelDia: Reserva[]; onCerrar: () => void; onGuardado: () => void;
}) {
  const { negocio, usuario } = usePanel();
  const [f, setF] = useState({
    fecha: reserva ? fechaAR(reserva.inicio) : fecha,
    hora: reserva ? horaAR(reserva.inicio) : "",
    personas: reserva?.personas ?? 2,
    nombre: reserva?.nombre ?? "",
    telefono: reserva?.telefono ?? "",
    notas: reserva?.notas ?? "",
    mesa_id: reserva?.mesa_id ?? "",
    origen: (reserva?.origen ?? "whatsapp") as OrigenReserva,
    estado: (reserva?.estado ?? "confirmada") as EstadoReserva,
  });
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const sugeridos = useMemo(() => (config ? horariosDe(config.franjas, config.intervalo_min) : []), [config]);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF({ ...f, [k]: v });
  // Aviso de turno lleno (no frena: el local decide). Solo con las reservas del día que se está mirando en la agenda.
  const cap = config?.capacidad_turno ?? null;
  const ocupacion = f.fecha === fecha ? ocupacionDe(reservasDelDia, reserva?.id) : null;
  const yaHay = (h: string) => (ocupacion ? ocupadasEn(f.fecha, h, ocupacion, config?.duracion_min ?? 90) : 0);
  const llenoEn = (h: string) => !!cap && yaHay(h) + f.personas > cap;

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!/^\d{2}:\d{2}$/.test(f.hora)) return setError("Elegí la hora.");
    const inicio = instante(f.fecha, f.hora);
    if (!reserva && new Date(inicio).getTime() < Date.now() - 3600_000) return setError("Esa fecha y hora ya pasaron.");
    const datos = {
      inicio, personas: f.personas, nombre: f.nombre.trim(), telefono: f.telefono.trim() || null, notas: f.notas.trim() || null,
      mesa_id: f.mesa_id || null, origen: f.origen, estado: f.estado,
    };
    setGuardando(true);
    const sb = supabase();
    const { error } = reserva
      ? await sb.from("reservas").update(datos).eq("id", reserva.id)
      : await sb.from("reservas").insert({ ...datos, negocio_id: negocio.id });
    setGuardando(false);
    if (error) return setError(textoError(error));
    onGuardado();
  }

  async function borrar() {
    if (!reserva || !confirm(`¿Borrar la reserva de ${reserva.nombre}? Si solo no viene, mejor marcala "Cancelada".`)) return;
    const { error } = await supabase().from("reservas").delete().eq("id", reserva.id);
    if (error) return setError(mensajeError(error));
    onGuardado();
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-tinta/30" onClick={onCerrar}>
      <aside role="dialog" aria-label={reserva ? "Editar reserva" : "Cargar reserva"} onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col overflow-y-auto bg-crema p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-titulo text-2xl">{reserva ? "Editar reserva" : "Cargar reserva"}</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="grid h-10 w-10 place-items-center rounded-full border border-borde bg-papel"><X size={18} /></button>
        </div>
        <form onSubmit={guardar} className="mt-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="etiqueta" htmlFor="r-fecha">Día</label>
              <input id="r-fecha" type="date" className="campo" required value={f.fecha} onChange={(e) => set("fecha", e.target.value)} /></div>
            <div><label className="etiqueta" htmlFor="r-hora">Hora</label>
              <input id="r-hora" type="time" className="campo" required step={300} value={f.hora} onChange={(e) => set("hora", e.target.value)} /></div>
          </div>
          {sugeridos.length > 0 && (
            <div className="flex flex-wrap gap-1.5" aria-label="Horarios del local">
              {sugeridos.map((h) => (
                <button type="button" key={h} onClick={() => set("hora", h)} title={llenoEn(h) ? "Turno lleno" : undefined}
                  className={`rounded-lg border px-2 py-1 text-xs font-bold ${f.hora === h ? "border-frutilla bg-frutilla text-white" : llenoEn(h) ? "border-borde bg-borde/60 text-suave line-through" : "border-borde bg-papel"}`}>{h}</button>
              ))}
            </div>
          )}
          {cap && /^\d{2}:\d{2}$/.test(f.hora) && llenoEn(f.hora) && (
            <p role="status" className="rounded-2xl bg-rubor p-3 text-sm text-frutilla-osc">
              Ojo: a las {f.hora} ya hay {yaHay(f.hora)} {yaHay(f.hora) === 1 ? "persona" : "personas"} y la capacidad es {cap}. Podés cargarla igual.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div><label className="etiqueta" htmlFor="r-personas">Personas</label>
              <input id="r-personas" type="number" min={1} max={200} className="campo" required value={f.personas} onChange={(e) => set("personas", Math.max(1, Number(e.target.value)))} /></div>
            <div><label className="etiqueta" htmlFor="r-origen">Llegó por</label>
              <select id="r-origen" className="campo" value={f.origen} onChange={(e) => set("origen", e.target.value as OrigenReserva)}>
                {ORIGENES.map((o) => <option key={o.id} value={o.id}>{o.texto}</option>)}
              </select></div>
          </div>
          <div><label className="etiqueta" htmlFor="r-nombre">Nombre</label>
            <input id="r-nombre" className="campo" required maxLength={80} value={f.nombre} onChange={(e) => set("nombre", e.target.value)} /></div>
          <div><label className="etiqueta" htmlFor="r-tel">Teléfono / WhatsApp (opcional)</label>
            <input id="r-tel" className="campo" inputMode="tel" maxLength={30} value={f.telefono} onChange={(e) => set("telefono", e.target.value)} /></div>
          <div><label className="etiqueta" htmlFor="r-mesa">Mesa (opcional)</label>
            <select id="r-mesa" className="campo" value={f.mesa_id} onChange={(e) => set("mesa_id", e.target.value)}>
              <option value="">Sin mesa por ahora</option>
              {mesas.map((m) => <option key={m.id} value={m.id}>{etiquetaMesa(m)}</option>)}
            </select></div>
          <div><label className="etiqueta" htmlFor="r-notas">Notas</label>
            <textarea id="r-notas" className="campo" rows={2} maxLength={500} value={f.notas} onChange={(e) => set("notas", e.target.value)} /></div>
          {reserva && (
            <div><label className="etiqueta" htmlFor="r-estado">Estado</label>
              <select id="r-estado" className="campo" value={f.estado} onChange={(e) => set("estado", e.target.value as EstadoReserva)}>
                {ESTADOS.map((s) => <option key={s.id} value={s.id}>{s.texto}</option>)}
              </select></div>
          )}
          {error && <p role="alert" className="rounded-2xl bg-rubor p-3 text-sm text-frutilla-osc">{error}</p>}
          <button className="btn-primario w-full" disabled={guardando}>{guardando ? "Guardando…" : reserva ? "Guardar cambios" : "Cargar reserva"}</button>
          {reserva && usuario.rol === "duenio" && (
            <button type="button" onClick={borrar} className="mx-auto flex items-center gap-1.5 text-sm text-suave underline"><Trash2 size={14} aria-hidden /> Borrar reserva</button>
          )}
        </form>
      </aside>
    </div>
  );
}

function textoError(e: unknown) {
  const m = (e as { message?: string })?.message ?? "";
  if (m.includes("mesa_ya_reservada")) return "Esa mesa ya tiene otra reserva en ese horario. Elegí otra mesa o dejala sin mesa.";
  if (m.includes("reserva_en_el_pasado")) return "Esa fecha y hora ya pasaron.";
  if (m.includes("mesa_invalida")) return "Esa mesa no es de este local.";
  if (m.includes("row-level security")) return "Las reservas están disponibles en el plan Mesa Match PRO.";
  return mensajeError(e);
}

/* ───────── Ajustes (dueño) ───────── */

function Ajustes({ inicial, direccion, onGuardado }: { inicial: ReservasConfig; direccion: string | null; onGuardado: () => void }) {
  const { negocio } = usePanel();
  const [c, setC] = useState<ReservasConfig>(inicial);
  const [guardando, setGuardando] = useState(false);
  const [ok, setOk] = useState(false);
  const [error, setError] = useState("");
  const [copiado, setCopiado] = useState("");
  const cambiar = <K extends keyof ReservasConfig>(k: K, v: ReservasConfig[K]) => { setC({ ...c, [k]: v }); setOk(false); };

  const link = direccion ? urlReservas(urlPublica(), direccion) : "";
  const iframe = link ? `<iframe src="${link}?embed=1" width="100%" height="720" style="border:0;max-width:480px" title="Reservas ${negocio.nombre}"></iframe>` : "";

  async function guardar() {
    setError("");
    for (const f of c.franjas) if (!f.desde || !f.hasta || f.desde >= f.hasta) return setError("Revisá los horarios: “desde” tiene que ser antes que “hasta”.");
    if (c.dias.length === 0) return setError("Elegí al menos un día.");
    if (c.min_personas > c.max_personas) return setError("El mínimo de personas no puede ser mayor al máximo.");
    setGuardando(true);
    const { error } = await supabase().from("reservas_config").upsert({
      ...c, whatsapp: c.whatsapp?.trim() || null, mensaje: c.mensaje?.trim() || null, negocio_id: negocio.id, actualizado_at: new Date().toISOString(),
    });
    setGuardando(false);
    if (error) return setError(error.message.includes("whatsapp") ? "Revisá el número de WhatsApp: solo números, con característica." : mensajeError(error));
    setOk(true);
    onGuardado();
  }

  async function copiar(texto: string, que: string) {
    try { await navigator.clipboard.writeText(texto); setCopiado(que); setTimeout(() => setCopiado(""), 2000); } catch {}
  }

  const num = (k: "intervalo_min" | "duracion_min" | "min_personas" | "max_personas" | "anticipacion_min_horas" | "anticipacion_max_dias") =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => cambiar(k, Number(e.target.value));

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        <section className="tarjeta p-5">
          <label className="flex items-center justify-between gap-3">
            <span><span className="block font-extrabold">Página de reservas</span>
              <span className="text-sm text-suave">Tus clientes eligen día, hora y personas y te escriben por WhatsApp.</span></span>
            <input type="checkbox" className="h-6 w-6 accent-[var(--color-frutilla)]" checked={c.activa} onChange={(e) => cambiar("activa", e.target.checked)} />
          </label>
          <label className="etiqueta mt-4" htmlFor="a-wa">WhatsApp que recibe las reservas</label>
          <input id="a-wa" className="campo" inputMode="tel" placeholder="Si lo dejás vacío, usamos el teléfono del local" value={c.whatsapp ?? ""}
            onChange={(e) => cambiar("whatsapp", e.target.value)} />
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-[var(--color-frutilla)]" checked={c.boton_en_carta} onChange={(e) => cambiar("boton_en_carta", e.target.checked)} />
            Mostrar “Reservá tu próxima visita” en la carta del QR
          </label>
        </section>

        <section className="tarjeta p-5">
          <h2 className="font-extrabold">Días y horarios</h2>
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Días que tomás reservas">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => {
              const on = c.dias.includes(d);
              return (
                <button key={d} type="button" aria-pressed={on} onClick={() => cambiar("dias", on ? c.dias.filter((x) => x !== d) : [...c.dias, d])}
                  className={`w-12 rounded-xl border py-2 text-sm font-bold ${on ? "border-frutilla bg-frutilla text-white" : "border-borde bg-papel text-suave"}`}>{DIAS_CORTOS[d]}</button>
              );
            })}
          </div>
          <p className="mt-4 text-sm text-suave">Horarios en los que se puede empezar una reserva</p>
          <ul className="mt-2 space-y-2">
            {c.franjas.map((f, i) => (
              <li key={i} className="flex items-center gap-2">
                <input type="time" aria-label="Desde" className="campo w-auto py-2" value={f.desde}
                  onChange={(e) => cambiar("franjas", c.franjas.map((x, j) => (j === i ? { ...x, desde: e.target.value } : x)))} />
                <span className="text-suave">a</span>
                <input type="time" aria-label="Hasta" className="campo w-auto py-2" value={f.hasta}
                  onChange={(e) => cambiar("franjas", c.franjas.map((x, j) => (j === i ? { ...x, hasta: e.target.value } : x)))} />
                {c.franjas.length > 1 && (
                  <button type="button" aria-label="Quitar horario" className="grid h-9 w-9 place-items-center rounded-full border border-borde bg-papel"
                    onClick={() => cambiar("franjas", c.franjas.filter((_, j) => j !== i))}><X size={15} /></button>
                )}
              </li>
            ))}
          </ul>
          {c.franjas.length < 6 && (
            <button type="button" className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-frutilla-osc"
              onClick={() => cambiar("franjas", [...c.franjas, { desde: "12:00", hasta: "15:00" }])}><Plus size={15} aria-hidden /> Agregar horario (ej: mediodía)</button>
          )}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div><label className="etiqueta" htmlFor="a-int">Turnos cada</label>
              <select id="a-int" className="campo" value={c.intervalo_min} onChange={num("intervalo_min")}>
                {[15, 30, 60, 90, 120].map((n) => <option key={n} value={n}>{n === 60 ? "1 hora" : n === 90 ? "1 h 30" : n === 120 ? "2 horas" : `${n} minutos`}</option>)}
              </select></div>
            <div><label className="etiqueta" htmlFor="a-dur">Cada reserva dura (minutos)</label>
              <input id="a-dur" type="number" min={30} max={360} step={15} className="campo" value={c.duracion_min} onChange={num("duracion_min")} /></div>
          </div>
        </section>

        <section className="tarjeta p-5">
          <h2 className="font-extrabold">Personas y anticipación</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div><label className="etiqueta" htmlFor="a-min">Mínimo por reserva</label>
              <input id="a-min" type="number" min={1} max={50} className="campo" value={c.min_personas} onChange={num("min_personas")} /></div>
            <div><label className="etiqueta" htmlFor="a-max">Máximo por reserva</label>
              <input id="a-max" type="number" min={1} max={100} className="campo" value={c.max_personas} onChange={num("max_personas")} /></div>
            <div><label className="etiqueta" htmlFor="a-cap">Capacidad por turno</label>
              <input id="a-cap" type="number" min={1} max={2000} className="campo" placeholder="Sin tope" value={c.capacidad_turno ?? ""}
                onChange={(e) => cambiar("capacidad_turno", e.target.value ? Number(e.target.value) : null)} /></div>
            <div><label className="etiqueta" htmlFor="a-amin">Reservar con al menos (horas)</label>
              <input id="a-amin" type="number" min={0} max={168} className="campo" value={c.anticipacion_min_horas} onChange={num("anticipacion_min_horas")} /></div>
            <div><label className="etiqueta" htmlFor="a-amax">Hasta cuántos días antes</label>
              <input id="a-amax" type="number" min={1} max={365} className="campo" value={c.anticipacion_max_dias} onChange={num("anticipacion_max_dias")} /></div>
          </div>
          <p className="mt-2 text-xs text-suave">Capacidad por turno: cuántas personas entran a la vez. En tu página de reservas solo se ofrecen los horarios con lugar, y en la agenda te avisa cuando un turno se llena (vos podés cargar igual).</p>
          <label className="etiqueta mt-4" htmlFor="a-msj">Mensaje en la página (opcional)</label>
          <textarea id="a-msj" className="campo" rows={2} maxLength={300} placeholder="Ej: Tolerancia de 15 minutos. Para grupos de más de 10, escribinos."
            value={c.mensaje ?? ""} onChange={(e) => cambiar("mensaje", e.target.value)} />
        </section>

        {error && <p role="alert" className="rounded-2xl bg-rubor p-3 text-sm text-frutilla-osc">{error}</p>}
        <div className="flex items-center gap-3">
          <button className="btn-primario" disabled={guardando} onClick={guardar}>{guardando ? "Guardando…" : "Guardar ajustes"}</button>
          {ok && <span role="status" className="font-bold text-menta">Guardado ✓</span>}
        </div>
      </div>

      <aside className="space-y-4">
        <section className="tarjeta p-5">
          <h2 className="font-extrabold">Tu link de reservas</h2>
          <p className="mt-1 text-sm text-suave">Ponelo en tu perfil de Google, en Instagram y donde quieras.</p>
          {!inicial.activa ? (
            <p className="mt-3 rounded-xl bg-crema p-3 text-sm text-suave">Las reservas están apagadas. Prendé la página de reservas y guardá: ahí te aparece tu link y el código para tu sitio.</p>
          ) : link ? (
            <>
              <p className="mt-3 break-all rounded-xl bg-crema p-3 text-sm font-bold">{link}</p>
              <div className="mt-2 flex gap-2">
                <button className="btn-secundario flex-1 px-3 py-2 text-sm" onClick={() => copiar(link, "link")}><Copy size={15} aria-hidden /> {copiado === "link" ? "¡Copiado!" : "Copiar"}</button>
                <a className="btn-secundario flex-1 px-3 py-2 text-sm" href={link} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} aria-hidden /> Ver</a>
              </div>
            </>
          ) : <p className="mt-3 text-sm text-suave">Cargando…</p>}
        </section>
        {iframe && inicial.activa && (
          <section className="tarjeta p-5">
            <h2 className="font-extrabold">Para tu sitio web</h2>
            <p className="mt-1 text-sm text-suave">Pegá este código donde quieras que aparezcan las reservas.</p>
            <pre className="mt-3 max-h-32 overflow-auto whitespace-pre-wrap break-all rounded-xl bg-crema p-3 text-xs">{iframe}</pre>
            <button className="btn-secundario mt-2 w-full px-3 py-2 text-sm" onClick={() => copiar(iframe, "iframe")}><Copy size={15} aria-hidden /> {copiado === "iframe" ? "¡Copiado!" : "Copiar código"}</button>
          </section>
        )}
      </aside>
    </div>
  );
}
