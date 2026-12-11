"use client";
// Clientes (plan PRO): una sola lista con los socios del Club, las ventas de mostrador con WhatsApp y las reservas.
// Segmentos automáticos, ficha con cumpleaños, WhatsApp de a uno con mensaje según el segmento y planilla para Excel.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, MessageCircle, Search, X } from "lucide-react";
import { usePanel } from "@/components/PanelContexto";
import { supabase } from "@/lib/supabase";
import { estiloMarca } from "@/lib/color";
import { mensajeError, precio } from "@/lib/formato";
import { NOMBRE_PLAN } from "@/lib/suscripcion";
import {
  MENSAJES, MESES, ORIGEN, SEGMENTOS, completar, contarSegmentos, diasDesde, enSegmento, enlaceWhatsappCliente,
  pisoMejores, planillaClientes, textoCumple, type Cliente, type Segmento,
} from "@/lib/clientes";

const INCLUYE = [
  ["Una sola lista", "Club, mostrador y reservas juntos, sin repetidos."],
  ["Segmentos solos", "Nuevos, frecuentes, dormidos, mejores clientes y cumpleaños."],
  ["WhatsApp con un toque", "Un mensaje pensado para cada grupo."],
  ["Planilla para Excel", "Te llevás tu lista cuando quieras."],
];

const haceTexto = (d: number | null) => (d === null ? "—" : d === 0 ? "hoy" : d === 1 ? "ayer" : `hace ${d} días`);

export default function Clientes() {
  const { negocio, usuario, suscripcion } = usePanel();
  const pro = (suscripcion?.plan_vigente ?? negocio.plan) === "premium";
  const estilo = estiloMarca(negocio.color);

  if (usuario.rol !== "duenio") return <p className="tarjeta p-6 text-center text-suave">Esta sección es solo para el dueño del local.</p>;
  if (!pro) {
    return (
      <section className="tarjeta mx-auto max-w-2xl p-6" style={estilo}>
        <p className="text-4xl" aria-hidden>🔒</p>
        <h1 className="mt-2 font-titulo text-3xl">Clientes</h1>
        <p className="mt-1 text-suave">Disponible en el plan {NOMBRE_PLAN.premium}. Conocé a tus clientes y hacé que vuelvan.</p>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {INCLUYE.map(([t, d]) => (
            <li key={t} className="rounded-2xl bg-crema/80 p-3"><p className="font-extrabold">{t}</p><p className="text-sm text-suave">{d}</p></li>
          ))}
        </ul>
        <Link href="/panel/suscripcion" className="btn-primario mt-5 inline-block">Ver planes</Link>
      </section>
    );
  }
  return <div style={estilo}><ClientesPro /></div>;
}

function ClientesPro() {
  const { negocio } = usePanel();
  const [lista, setLista] = useState<Cliente[] | null>(null);
  const [error, setError] = useState("");
  const [segmento, setSegmento] = useState<Segmento>("todos");
  const [busqueda, setBusqueda] = useState("");
  const [mensaje, setMensaje] = useState(MENSAJES.todos);
  const [abierto, setAbierto] = useState<Cliente | null>(null);
  const [enviados, setEnviados] = useState<Set<string>>(new Set());

  const cargar = useCallback(async () => {
    const { data, error } = await supabase().rpc("clientes_lista");
    if (error) return setError(mensajeError(error));
    setLista((data ?? []) as Cliente[]);
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const piso = useMemo(() => pisoMejores(lista ?? []), [lista]);
  const cuentas = useMemo(() => contarSegmentos(lista ?? []), [lista]);
  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const qDig = q.replace(/\D/g, "");
    return (lista ?? []).filter((c) => enSegmento(c, segmento, piso)).filter((c) => !q
      || c.nombre.toLowerCase().includes(q) || (c.email ?? "").toLowerCase().includes(q)
      || (qDig.length >= 3 && (c.telefono ?? "").replace(/\D/g, "").includes(qDig)));
  }, [lista, segmento, piso, busqueda]);

  function elegir(s: Segmento) {
    setSegmento(s);
    setMensaje(MENSAJES[s]);
  }

  function bajarPlanilla() {
    const blob = new Blob([planillaClientes(visibles)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `clientes-${segmento}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  if (!lista) return error ? <p role="alert" className="rounded-2xl bg-rubor p-3 text-sm text-frutilla-osc">{error}</p> : <p className="text-suave">Cargando…</p>;
  const ayuda = SEGMENTOS.find((s) => s.id === segmento)?.ayuda;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-titulo text-3xl">Clientes</h1>
        <span className="rounded-full bg-choco px-3 py-1 text-xs font-extrabold text-white">{NOMBRE_PLAN.premium}</span>
        <button onClick={bajarPlanilla} disabled={!visibles.length} className="btn-secundario ml-auto inline-flex items-center gap-2">
          <Download size={16} /> Bajar para Excel
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {SEGMENTOS.map((s) => (
          <button key={s.id} onClick={() => elegir(s.id)} aria-pressed={segmento === s.id}
            className={`tarjeta p-3 text-left transition ${segmento === s.id ? "!border-frutilla !bg-frutilla !text-white" : ""}`}>
            <p className="font-titulo text-3xl">{cuentas[s.id]}</p>
            <p className="text-sm font-bold">{s.texto}</p>
          </button>
        ))}
      </div>

      <section className="tarjeta min-w-0 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h2 className="text-lg font-extrabold">{SEGMENTOS.find((s) => s.id === segmento)?.texto}</h2>
            <p className="text-sm text-suave">{ayuda}</p>
          </div>
          <label className="relative ml-auto w-full sm:w-64">
            <span className="sr-only">Buscar cliente</span>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-suave" />
            <input className="campo pl-9" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Nombre, WhatsApp o email" />
          </label>
        </div>

        <label className="mt-4 block">
          <span className="etiqueta">Mensaje para este grupo ({"{nombre}"} se cambia por el nombre de cada uno)</span>
          <textarea className="campo min-h-20" value={mensaje} onChange={(e) => setMensaje(e.target.value)} maxLength={600} />
        </label>

        {lista.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-crema p-4 text-sm text-suave">
            Todavía no hay clientes. Aparecen solos cuando se suman al Club, cuando cargás el WhatsApp en una venta de mostrador o en una reserva.
          </p>
        ) : visibles.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-crema p-4 text-sm text-suave">Nadie en este grupo por ahora.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="text-left text-xs uppercase tracking-wide text-suave">
                <th className="py-2 pr-2 font-extrabold">Cliente</th><th className="py-2 pr-2 font-extrabold">Visitas</th>
                <th className="py-2 pr-2 font-extrabold">Gastó</th><th className="py-2 pr-2 font-extrabold">Última vez</th>
                <th className="py-2 font-extrabold">Mensaje</th>
              </tr></thead>
              <tbody>
                {visibles.map((c) => {
                  const wa = c.baja ? null : enlaceWhatsappCliente(c, mensaje, negocio.nombre);
                  return (
                    <tr key={c.clave} className="border-t border-borde align-middle">
                      <td className="py-2.5 pr-2">
                        <button onClick={() => setAbierto(c)} className="text-left">
                          <span className="font-bold underline decoration-borde underline-offset-4">{c.nombre}</span>
                          <span className="block text-xs text-suave">
                            {c.origenes.map((o) => ORIGEN[o]).join(" · ")}{c.cumple_mes ? ` · 🎂 ${textoCumple(c)}` : ""}
                          </span>
                        </button>
                      </td>
                      <td className="py-2.5 pr-2">{c.visitas}</td>
                      <td className="py-2.5 pr-2">{Number(c.gasto) > 0 ? precio(c.gasto) : "—"}</td>
                      <td className="py-2.5 pr-2">{haceTexto(diasDesde(c.ultima ?? c.primera))}</td>
                      <td className="py-2.5">
                        {c.baja ? <span className="text-xs text-suave">Pidió no recibir promos</span>
                          : wa ? (
                            <a href={wa} target="_blank" rel="noreferrer" onClick={() => setEnviados((s) => new Set(s).add(c.clave))}
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ${enviados.has(c.clave) ? "border border-borde bg-papel text-suave" : "bg-frutilla text-white"}`}>
                              <MessageCircle size={15} /> {enviados.has(c.clave) ? "Enviado" : "WhatsApp"}
                            </a>
                          ) : <span className="text-xs text-suave">Solo email</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {abierto && (
        <Ficha cliente={abierto} local={negocio.nombre} mensaje={mensaje} onCerrar={() => setAbierto(null)}
          onGuardado={(c) => { setAbierto(c); setLista((l) => l?.map((x) => (x.clave === c.clave ? c : x)) ?? null); }} />
      )}
    </div>
  );
}

function Ficha({ cliente: c, local, mensaje, onCerrar, onGuardado }: {
  cliente: Cliente; local: string; mensaje: string; onCerrar: () => void; onGuardado: (c: Cliente) => void;
}) {
  const [dia, setDia] = useState(c.cumple_dia ? String(c.cumple_dia) : "");
  const [mes, setMes] = useState(c.cumple_mes ? String(c.cumple_mes) : "");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState(false);
  const wa = c.baja ? null : enlaceWhatsappCliente(c, mensaje, local);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true); setError(""); setOk(false);
    const d = dia ? Number(dia) : null, m = mes ? Number(mes) : null;
    const { error } = await supabase().rpc("clientes_guardar_cumple", { p_clave: c.clave, p_dia: d, p_mes: m });
    setGuardando(false);
    if (error) return setError(mensajeError(error));
    setOk(true);
    onGuardado({ ...c, cumple_dia: d, cumple_mes: m });
  }

  const datos: [string, string][] = [
    ["WhatsApp", c.telefono ?? "—"],
    ["Email", c.email ?? "—"],
    ["Visitas", String(c.visitas)],
    ["Gastó en mostrador", Number(c.gasto) > 0 ? precio(c.gasto) : "—"],
    ["Primera vez", new Date(c.primera).toLocaleDateString("es-AR")],
    ["Última vez", haceTexto(diasDesde(c.ultima ?? c.primera))],
    ["Viene de", c.origenes.map((o) => ORIGEN[o]).join(", ")],
    ["Promos", c.socio ? (c.promos ? "Acepta" : "No quiere") : "—"],
  ];

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-tinta/30" onClick={onCerrar}>
      <aside role="dialog" aria-label={`Ficha de ${c.nombre}`} onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col overflow-y-auto bg-crema p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-titulo text-2xl">{c.nombre}</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="grid h-10 w-10 place-items-center rounded-full border border-borde bg-papel"><X size={18} /></button>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3">
          {datos.map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-papel p-3"><dt className="text-xs text-suave">{k}</dt><dd className="break-words font-bold">{v}</dd></div>
          ))}
        </dl>

        <form onSubmit={guardar} className="mt-5 space-y-3">
          <p className="font-extrabold">🎂 Cumpleaños</p>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="etiqueta">Día</span>
              <select className="campo" value={dia} onChange={(e) => { setDia(e.target.value); setOk(false); }}>
                <option value="">—</option>
                {Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
              </select>
            </label>
            <label className="block"><span className="etiqueta">Mes</span>
              <select className="campo" value={mes} onChange={(e) => { setMes(e.target.value); setOk(false); }}>
                <option value="">—</option>
                {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
            </label>
          </div>
          {error && <p role="alert" className="rounded-2xl bg-rubor p-3 text-sm text-frutilla-osc">{error}</p>}
          {ok && <p className="text-sm font-bold text-menta">Guardado.</p>}
          <button disabled={guardando || (!dia) !== (!mes)} className="btn-secundario w-full">{guardando ? "Guardando…" : "Guardar cumpleaños"}</button>
        </form>

        <div className="mt-5 space-y-2">
          <p className="font-extrabold">Mensaje</p>
          <p className="whitespace-pre-wrap rounded-2xl bg-papel p-3 text-sm">{completar(mensaje, c, local)}</p>
          {c.baja ? <p className="text-sm text-suave">Pidió no recibir promos del Club.</p>
            : wa ? <a href={wa} target="_blank" rel="noreferrer" className="btn-primario inline-flex w-full items-center justify-center gap-2"><MessageCircle size={18} /> Mandar por WhatsApp</a>
              : <p className="text-sm text-suave">No tiene WhatsApp cargado.</p>}
        </div>
      </aside>
    </div>
  );
}
