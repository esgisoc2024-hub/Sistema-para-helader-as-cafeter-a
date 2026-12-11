"use client";
// Página pública de reservas de cada local: mesamatch.com/reservar/<dirección-del-local>.
// El cliente elige personas, día, hora y pone su nombre; al final se abre el WhatsApp del local con el mensaje armado.
// No se guarda nada en Mesa Match: el local confirma por WhatsApp y, si quiere, la anota en su agenda del panel.
// ?embed=1: versión para meter dentro del sitio del local con un iframe (sin fondo ni márgenes grandes).
import { use, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarDays, ChevronLeft, Clock, MessageCircle, Minus, Plus, Users } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { estiloMarca } from "@/lib/color";
import { Fondo } from "@/components/Fondo";
import {
  enlaceReservaWhatsapp, fechaCorta, fechaLarga, fechasDisponibles, horariosDisponibles, mensajeReserva, ocupadasEn, type ReservasLocal,
} from "@/lib/reservas";

type Paso = 1 | 2 | 3 | 4;
const PASOS = ["Personas y día", "Horario", "Tus datos", "Confirmar"];

export default function Reservar({ params }: { params: Promise<{ direccion: string }> }) {
  const { direccion } = use(params);
  const embebido = useSearchParams().get("embed") === "1";
  const [local, setLocal] = useState<ReservasLocal | null | undefined>(undefined);
  const [paso, setPaso] = useState<Paso>(1);
  const [personas, setPersonas] = useState(2);
  const [fecha, setFecha] = useState("");
  const [hora, setHora] = useState("");
  const [nombre, setNombre] = useState("");
  const [notas, setNotas] = useState("");
  const [enviado, setEnviado] = useState(false);
  // Personas ya anotadas en la agenda del local para ese día (sin nombres): sirve para no ofrecer turnos llenos.
  const [ocupacion, setOcupacion] = useState<{ fecha: string; datos: { inicio: string; personas: number }[] } | null>(null);

  useEffect(() => {
    supabase().rpc("reservas_local", { p_direccion: direccion }).then(({ data, error }) => {
      const l = error ? null : (data as ReservasLocal | null);
      setLocal(l);
      if (l?.disponible) setPersonas((p) => Math.min(Math.max(p, l.min_personas ?? 1), l.max_personas ?? 10));
    });
  }, [direccion]);

  const fechas = useMemo(() => (local?.disponible ? fechasDisponibles(local) : []), [local]);
  const conTope = !!local?.disponible && !!local.capacidad_turno;
  useEffect(() => {
    if (!conTope || !fecha) return;
    let vigente = true;
    supabase().rpc("reservas_ocupacion", { p_direccion: direccion, p_fecha: fecha }).then(({ data, error }) => {
      if (vigente) setOcupacion({ fecha, datos: error ? [] : ((data ?? []) as { inicio: string; personas: number }[]) });
    });
    return () => { vigente = false; };
  }, [conTope, direccion, fecha]);
  const cargandoLugar = conTope && ocupacion?.fecha !== fecha;
  const horarios = useMemo(() => {
    if (!local?.disponible || !fecha) return [];
    const todos = horariosDisponibles(local, fecha);
    if (!local.capacidad_turno || ocupacion?.fecha !== fecha) return todos;
    const cap = local.capacidad_turno;
    return todos.filter((h) => ocupadasEn(fecha, h, ocupacion.datos, local.duracion_min ?? 90) + personas <= cap);
  }, [local, fecha, ocupacion, personas]);
  useEffect(() => { if (!fecha && fechas.length) setFecha(fechas[0]); }, [fechas, fecha]);

  if (local === undefined) return <main className="grid min-h-dvh place-items-center text-suave">Cargando…</main>;
  if (local === null) return <main className="grid min-h-dvh place-items-center p-8 text-center text-suave">No encontramos este local.</main>;

  const marca = estiloMarca(local.color);
  const contenedor = embebido ? "mx-auto max-w-md p-3" : "mx-auto min-h-dvh max-w-md px-4 py-6";

  const cabecera = (
    <header className="flex items-center gap-3">
      {local.logo_url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={local.logo_url} alt="" className="h-14 w-14 shrink-0 rounded-2xl bg-papel object-contain shadow-md" />
        : <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-frutilla font-titulo text-2xl text-white">{local.negocio.slice(0, 1)}</span>}
      <div className="min-w-0">
        <h1 className="font-titulo text-3xl leading-none sobre-fondo">{local.negocio}</h1>
        <p className="mt-1 text-sm text-suave sobre-fondo">{local.direccion || "Reservá tu mesa"}</p>
      </div>
    </header>
  );

  if (!local.disponible) {
    return (
      <main className={contenedor} style={marca}>
        {!embebido && <Fondo />}
        {cabecera}
        <p className="tarjeta mt-6 p-5 text-center text-suave">Por ahora este local no toma reservas por acá. Escribiles o acercate al local.</p>
      </main>
    );
  }

  const min = local.min_personas ?? 1;
  const max = local.max_personas ?? 10;
  const mensaje = mensajeReserva(local.negocio, { fecha, hora, personas, nombre, notas });
  const enlace = enlaceReservaWhatsapp(local.whatsapp ?? "", mensaje);

  return (
    <main className={contenedor} style={marca}>
      {!embebido && <Fondo url={local.portada_url} tipo={local.portada_tipo} />}
      {cabecera}

      {/* Pasos */}
      <ol className="mt-5 grid grid-cols-4 gap-1.5" aria-label="Pasos">
        {PASOS.map((p, i) => (
          <li key={p} aria-current={paso === i + 1 ? "step" : undefined}>
            <span className={`block h-1.5 rounded-full ${i + 1 <= paso ? "bg-frutilla" : "bg-borde"}`} />
            <span className={`mt-1 block truncate text-[11px] font-bold ${i + 1 === paso ? "text-frutilla-osc" : "text-suave"}`}>{p}</span>
          </li>
        ))}
      </ol>

      <section className="tarjeta mt-4 p-5">
        {paso > 1 && (
          <button onClick={() => setPaso((paso - 1) as Paso)} className="-ml-1 mb-2 inline-flex items-center gap-1 text-sm font-bold text-suave">
            <ChevronLeft size={16} aria-hidden /> Volver
          </button>
        )}

        {paso === 1 && (
          <>
            <h2 className="flex items-center gap-2 font-titulo text-xl"><Users size={20} aria-hidden className="text-frutilla" /> ¿Cuántos son?</h2>
            <div className="mt-3 flex items-center justify-between rounded-2xl border border-borde bg-papel p-2">
              <button aria-label="Una persona menos" className="grid h-11 w-11 place-items-center rounded-xl bg-crema disabled:opacity-40"
                disabled={personas <= min} onClick={() => setPersonas(personas - 1)}><Minus size={18} /></button>
              <p className="text-center"><span className="font-titulo text-3xl">{personas}</span> <span className="text-suave">{personas === 1 ? "persona" : "personas"}</span></p>
              <button aria-label="Una persona más" className="grid h-11 w-11 place-items-center rounded-xl bg-crema disabled:opacity-40"
                disabled={personas >= max} onClick={() => setPersonas(personas + 1)}><Plus size={18} /></button>
            </div>
            {personas >= max && <p className="mt-1 text-xs text-suave">¿Son más de {max}? Escribile directo al local.</p>}

            <h2 className="mt-5 flex items-center gap-2 font-titulo text-xl"><CalendarDays size={20} aria-hidden className="text-frutilla" /> ¿Qué día?</h2>
            {fechas.length === 0
              ? <p className="mt-2 text-sm text-suave">No hay días disponibles por ahora.</p>
              : <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
                  {fechas.map((f) => {
                    const [dia, num] = fechaCorta(f).replace(",", "").split(" ");
                    return (
                      <button key={f} onClick={() => setFecha(f)} aria-pressed={fecha === f}
                        className={`flex w-16 shrink-0 flex-col items-center rounded-2xl border-2 py-2 transition ${fecha === f ? "border-frutilla bg-frutilla text-white" : "border-borde bg-papel"}`}>
                        <span className="text-xs font-bold uppercase">{dia}</span>
                        <span className="font-titulo text-xl leading-tight">{num}</span>
                      </button>
                    );
                  })}
                </div>}
            <button className="btn-primario mt-5 w-full" disabled={!fecha} onClick={() => { setHora(""); setPaso(2); }}>Ver horarios</button>
          </>
        )}

        {paso === 2 && (
          <>
            <h2 className="flex items-center gap-2 font-titulo text-xl"><Clock size={20} aria-hidden className="text-frutilla" /> ¿A qué hora?</h2>
            <p className="text-sm text-suave">{fechaLarga(fecha)} · {personas} {personas === 1 ? "persona" : "personas"}</p>
            {cargandoLugar
              ? <p className="mt-3 text-sm text-suave">Buscando lugar…</p>
              : horarios.length === 0
              ? <p className="mt-3 text-sm text-suave">Ese día ya no hay lugar para {personas} {personas === 1 ? "persona" : "personas"}. Elegí otro día o escribile al local.</p>
              : <div className="mt-3 grid grid-cols-4 gap-2">
                  {horarios.map((h) => (
                    <button key={h} onClick={() => setHora(h)} aria-pressed={hora === h}
                      className={`rounded-xl border-2 py-2.5 font-bold transition ${hora === h ? "border-frutilla bg-frutilla text-white" : "border-borde bg-papel"}`}>{h}</button>
                  ))}
                </div>}
            <button className="btn-primario mt-5 w-full" disabled={!hora} onClick={() => setPaso(3)}>Seguir</button>
          </>
        )}

        {paso === 3 && (
          <form onSubmit={(e) => { e.preventDefault(); if (nombre.trim()) setPaso(4); }}>
            <h2 className="font-titulo text-xl">¿A nombre de quién?</h2>
            <label className="etiqueta mt-3" htmlFor="nombre">Nombre y apellido</label>
            <input id="nombre" className="campo" autoComplete="name" maxLength={80} required value={nombre} onChange={(e) => setNombre(e.target.value)} />
            <label className="etiqueta mt-3" htmlFor="notas">Algo que el local tenga que saber (opcional)</label>
            <textarea id="notas" className="campo" rows={2} maxLength={200} placeholder="Cumpleaños, silla para bebé, celíacos…" value={notas} onChange={(e) => setNotas(e.target.value)} />
            <button className="btn-primario mt-5 w-full" disabled={!nombre.trim()}>Seguir</button>
          </form>
        )}

        {paso === 4 && (
          <>
            <h2 className="font-titulo text-xl">Revisá tu reserva</h2>
            <dl className="mt-3 divide-y divide-borde rounded-2xl border border-borde bg-papel text-sm">
              {[["Día", fechaLarga(fecha)], ["Hora", hora], ["Personas", String(personas)], ["A nombre de", nombre.trim()],
                ...(notas.trim() ? [["Nota", notas.trim()]] : [])].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 px-4 py-2.5"><dt className="text-suave">{k}</dt><dd className="text-right font-bold">{v}</dd></div>
              ))}
            </dl>
            <a href={enlace} target="_blank" rel="noopener noreferrer" onClick={() => setEnviado(true)}
              className="btn-primario mt-5 w-full">
              <MessageCircle size={20} aria-hidden /> Reservar por WhatsApp
            </a>
            <p className="mt-3 text-center text-sm text-suave">
              {enviado
                ? "Mandá el mensaje en WhatsApp. El local te va a responder para confirmar tu reserva."
                : "Se abre WhatsApp con el mensaje listo. Tu reserva queda confirmada cuando el local te responda."}
            </p>
          </>
        )}
      </section>

      {local.mensaje && <p className="mt-4 rounded-2xl bg-papel/80 p-4 text-sm text-suave">{local.mensaje}</p>}
      <p className="mt-4 text-center text-xs text-suave sobre-fondo">Reservas con <a href="https://mesamatch.com" target="_blank" rel="noopener noreferrer" className="underline">Mesa Match</a></p>
    </main>
  );
}
