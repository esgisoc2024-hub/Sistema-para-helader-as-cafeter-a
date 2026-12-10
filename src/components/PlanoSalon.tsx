"use client";

import { useEffect, useRef, useState, type PointerEvent as EventoPuntero } from "react";
import { Circle, Pencil, Plus, Square, Trash2, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { mensajeError, precio } from "@/lib/formato";
import type { Mesa, Sector } from "@/lib/tipos";

// La grilla del plano: cada casillero es una mesa. Límites iguales a los de la base (pos_x 0-39, pos_y 0-29).
export const COLUMNAS = 40;
export const FILAS = 30;
const CELDA = 52;
const CELDA_MAX = 52;

export const enPlano = (m: Mesa) => m.sector_id !== null && m.pos_x !== null && m.pos_y !== null;
export const etiquetaMesa = (m: Mesa) => `Mesa ${m.numero}${m.nombre ? ` · ${m.nombre}` : ""}`;

const COLOR_ESTADO = {
  // Todo sale del color del local (--color-frutilla): libre = contorno, ocupada = lleno; pide la cuenta en oscuro.
  libre: "bg-papel text-frutilla border-frutilla",
  ocupada: "bg-frutilla text-white border-frutilla-osc",
  pide_cuenta: "bg-tinta text-white border-tinta",
} as const;

function medida(mesas: Mesa[], margen: number, minCol: number, minFil: number) {
  const xs = mesas.map((m) => m.pos_x ?? 0);
  const ys = mesas.map((m) => m.pos_y ?? 0);
  return {
    cols: Math.min(COLUMNAS, Math.max(minCol, (xs.length ? Math.max(...xs) : 0) + 1 + margen)),
    fils: Math.min(FILAS, Math.max(minFil, (ys.length ? Math.max(...ys) : 0) + 1 + margen)),
  };
}

/** Pestañas de sectores. Cada una muestra cuántas mesas están ocupadas en ese sector. */
export function PestanasSector({ sectores, activo, onElegir, contar, extra }: {
  sectores: { id: string; nombre: string }[]; activo: string; onElegir: (id: string) => void;
  contar?: (id: string) => number; extra?: React.ReactNode;
}) {
  return (
    <div role="tablist" aria-label="Sectores" className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
      {sectores.map((s) => {
        const n = contar?.(s.id) ?? 0;
        const sel = s.id === activo;
        return (
          <button key={s.id} role="tab" aria-selected={sel} onClick={() => onElegir(s.id)}
            className={`flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-bold transition ${sel ? "border-frutilla bg-frutilla text-white" : "border-borde bg-papel text-tinta hover:bg-crema"}`}>
            {s.nombre}
            {n > 0 && <span className={`rounded-full px-1.5 text-xs ${sel ? "bg-white/25" : "bg-frutilla/15 text-frutilla-osc"}`} title={`${n} ocupadas`}>{n}</span>}
          </button>
        );
      })}
      {extra}
    </div>
  );
}

/** Lo que ve el mozo: el plano del sector con el estado de cada mesa en vivo. */
export function PlanoVista({ mesas, elegida, onElegir, total, reservada }: {
  mesas: Mesa[]; elegida: string | null; onElegir: (id: string) => void; total: (id: string) => number;
  /** Hora de la reserva ("21:00") si la mesa está reservada ahora: se marca con una etiqueta arriba. */
  reservada?: (id: string) => string | undefined;
}) {
  // Se corta el espacio vacío de arriba y la izquierda, y el casillero se achica para que entre en el celular.
  const x0 = mesas.length ? Math.min(...mesas.map((m) => m.pos_x!)) : 0;
  const y0 = mesas.length ? Math.min(...mesas.map((m) => m.pos_y!)) : 0;
  const cols = mesas.length ? Math.max(...mesas.map((m) => m.pos_x!)) - x0 + 1 : 1;
  const fils = mesas.length ? Math.max(...mesas.map((m) => m.pos_y!)) - y0 + 1 : 1;
  const caja = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(0);
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setAncho(el.clientWidth - 24));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const CELDA = ancho ? Math.max(38, Math.min(CELDA_MAX, Math.floor(ancho / cols))) : CELDA_MAX;
  const sobra = cols * CELDA > ancho + 1 && ancho > 0;
  return (
    <div>
    {sobra && <p className="mb-1 text-right text-xs text-suave">Deslizá el plano para ver todas las mesas →</p>}
    <div ref={caja} className="tarjeta overflow-auto p-3">
      <div className="relative" style={{ width: cols * CELDA, height: fils * CELDA }}>
        {mesas.map((m) => (
          <button key={m.id} onClick={() => onElegir(m.id)} aria-label={`${etiquetaMesa(m)}: ${m.estado === "libre" ? "libre" : m.estado === "ocupada" ? "ocupada" : "pide la cuenta"}${reservada?.(m.id) ? `, reservada ${reservada(m.id)}` : ""}`}
            className={`absolute flex flex-col items-center justify-center border-2 leading-none shadow-sm transition active:scale-95 ${m.forma === "redonda" ? "rounded-full" : "rounded-xl"} ${COLOR_ESTADO[m.estado]} ${elegida === m.id ? "ring-4 ring-frutilla/40" : ""}`}
            style={{ left: (m.pos_x! - x0) * CELDA + 3, top: (m.pos_y! - y0) * CELDA + 3, width: CELDA - 6, height: CELDA - 6 }}>
            <span className={`font-titulo ${CELDA < 46 ? "text-base" : "text-lg"}`}>{m.numero}</span>
            {m.estado === "libre" && m.nombre && CELDA >= 44 && <span className="mt-0.5 block max-w-full truncate px-0.5 text-[9px] font-semibold">{m.nombre}</span>}
            {m.estado !== "libre" && CELDA >= 44 && <span className="mt-0.5 text-[10px] font-bold">{m.estado === "pide_cuenta" ? "Cuenta" : precioCorto(total(m.id))}</span>}
            {reservada?.(m.id) && (
              <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-frutilla bg-papel px-1.5 text-[9px] font-extrabold leading-4 text-frutilla-osc shadow-sm"
                aria-label={`Reservada ${reservada(m.id)}`}>
                R {reservada(m.id)}
              </span>
            )}
            {m.llamado_at && (
              <span className="absolute -right-1.5 -top-1.5 h-4 w-4" aria-label="Llamando">
                <span className="absolute inset-0 animate-ping rounded-full bg-limon" />
                <span className="absolute inset-0 rounded-full bg-limon ring-2 ring-white" />
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
    </div>
  );
}

// $12.500 → "12,5k" para que entre en la mesa del plano.
function precioCorto(n: number) {
  if (n >= 1000) return `${(n / 1000).toLocaleString("es-AR", { maximumFractionDigits: 1 })}k`;
  return precio(n);
}

export function Referencias({ conReservas = false }: { conReservas?: boolean }) {
  return (
    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-suave">
      {conReservas && <span className="flex items-center gap-1.5"><i className="rounded-full border border-frutilla bg-papel px-1 text-[9px] font-extrabold not-italic leading-3 text-frutilla-osc">R</i> Reservada (desde 30 min antes)</span>}
      <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded border-2 border-frutilla bg-papel" /> Libre</span>
      <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-frutilla" /> Ocupada</span>
      <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-tinta" /> Pide la cuenta</span>
      <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-full bg-limon ring-2 ring-white" /> Punto: te llama</span>
    </p>
  );
}

/** Editor del dueño: sectores, mesas arrastrables (con el dedo o el mouse), forma, número y nombre. */
export function EditorPlano({ negocioId, mesas, sectores, onCambio, onListo }: {
  negocioId: string; mesas: Mesa[]; sectores: Sector[]; onCambio: () => Promise<void> | void; onListo: () => void;
}) {
  const [activo, setActivo] = useState<string>(sectores[0]?.id ?? "");
  const [elegida, setElegida] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [nuevoSector, setNuevoSector] = useState<string | null>(sectores.length === 0 ? "Salón" : null);
  const [renombrar, setRenombrar] = useState<string | null>(null);
  const [nuevoNumero, setNuevoNumero] = useState("");
  // Copia local para que la mesa quede donde se soltó sin esperar a la base.
  const [local, setLocal] = useState<Record<string, Partial<Mesa>>>({});
  const grilla = useRef<HTMLDivElement>(null);
  const arrastre = useRef<{ id: string; x0: number; y0: number; movio: boolean } | null>(null);
  const [fantasma, setFantasma] = useState<{ id: string; x: number; y: number } | null>(null);

  const todas = mesas.map((m) => ({ ...m, ...local[m.id] }) as Mesa);
  const sectorActivo = sectores.find((s) => s.id === activo) ?? sectores[0];
  const enSector = todas.filter((m) => enPlano(m) && m.sector_id === sectorActivo?.id);
  const sinUbicar = todas.filter((m) => !enPlano(m)).sort((a, b) => a.numero - b.numero);
  const { cols, fils } = medida(enSector, 4, 12, 8);
  const mesa = todas.find((m) => m.id === elegida) ?? null;

  async function guardar(id: string, cambios: Partial<Mesa>) {
    setError("");
    setLocal((l) => ({ ...l, [id]: { ...l[id], ...cambios } }));
    const { error } = await supabase().from("mesas").update(cambios).eq("id", id);
    if (error) {
      setError(mensajeError(error));
      setLocal((l) => { const c = { ...l }; delete c[id]; return c; });
    }
    await onCambio();
    return !error;
  }

  async function ubicar(id: string, x: number, y: number) {
    if (!sectorActivo) return setError("Primero creá un sector (por ejemplo “Salón”).");
    const antes = todas.find((m) => m.id === id);
    const ocupante = enSector.find((m) => m.pos_x === x && m.pos_y === y && m.id !== id);
    // Si se suelta sobre otra mesa, intercambian lugares (o la otra sale del plano si esta venía de afuera).
    if (ocupante) {
      if (antes && enPlano(antes) && antes.sector_id === sectorActivo.id) await guardar(ocupante.id, { pos_x: antes.pos_x, pos_y: antes.pos_y });
      else await guardar(ocupante.id, { sector_id: null, pos_x: null, pos_y: null });
    }
    await guardar(id, { sector_id: sectorActivo.id, pos_x: x, pos_y: y });
  }

  function celda(e: { clientX: number; clientY: number }) {
    const r = grilla.current?.getBoundingClientRect();
    if (!r) return null;
    const x = Math.floor((e.clientX - r.left) / CELDA);
    const y = Math.floor((e.clientY - r.top) / CELDA);
    return x >= 0 && y >= 0 && x < cols && y < fils ? { x, y } : null;
  }

  const alApretar = (id: string) => (e: EventoPuntero<HTMLElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    arrastre.current = { id, x0: e.clientX, y0: e.clientY, movio: false };
  };
  const alMover = (e: EventoPuntero<HTMLElement>) => {
    const a = arrastre.current;
    if (!a) return;
    if (!a.movio && Math.hypot(e.clientX - a.x0, e.clientY - a.y0) < 6) return;
    a.movio = true;
    const c = celda(e);
    setFantasma(c ? { id: a.id, ...c } : null);
  };
  const alSoltar = (e: EventoPuntero<HTMLElement>) => {
    const a = arrastre.current;
    arrastre.current = null;
    setFantasma(null);
    if (!a) return;
    if (!a.movio) return setElegida((x) => (x === a.id ? null : a.id));
    const c = celda(e);
    if (c) { setElegida(a.id); ubicar(a.id, c.x, c.y); }
  };

  // Con una mesa elegida, tocar un lugar vacío la lleva ahí (más cómodo en el celular que arrastrar).
  function tocarGrilla(e: React.MouseEvent) {
    if (!elegida || e.target !== e.currentTarget) return;
    const c = celda(e);
    if (c) ubicar(elegida, c.x, c.y);
  }

  async function crearSector() {
    const nombre = (nuevoSector ?? "").trim();
    if (!nombre) return;
    setError("");
    const { data, error } = await supabase().from("sectores")
      .insert({ negocio_id: negocioId, nombre, orden: sectores.length }).select("id").single();
    if (error) return setError(mensajeError(error));
    setNuevoSector(null);
    await onCambio();
    setActivo(data.id);
  }

  async function renombrarSector() {
    const nombre = (renombrar ?? "").trim();
    if (!nombre || !sectorActivo) return;
    const { error } = await supabase().from("sectores").update({ nombre }).eq("id", sectorActivo.id);
    if (error) return setError(mensajeError(error));
    setRenombrar(null);
    onCambio();
  }

  async function borrarSector() {
    if (!sectorActivo) return;
    if (!confirm(`¿Borrar el sector “${sectorActivo.nombre}”? Sus mesas no se borran: quedan para ubicar en otro sector.`)) return;
    const sb = supabase();
    await sb.from("mesas").update({ sector_id: null, pos_x: null, pos_y: null }).eq("sector_id", sectorActivo.id);
    const { error } = await sb.from("sectores").delete().eq("id", sectorActivo.id);
    if (error) return setError(mensajeError(error));
    setLocal({});
    setActivo(sectores.find((s) => s.id !== sectorActivo.id)?.id ?? "");
    onCambio();
  }

  async function agregarMesa() {
    const numero = Number(nuevoNumero);
    if (!Number.isInteger(numero) || numero < 1) return setError("Escribí un número de mesa (por ejemplo 100).");
    setError("");
    const { error } = await supabase().from("mesas").insert({ negocio_id: negocioId, numero });
    if (error) return setError(mensajeError(error));
    setNuevoNumero("");
    onCambio();
  }

  const proximo = Math.max(0, ...mesas.map((m) => m.numero)) + 1;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-suave">Arrastrá cada mesa a su lugar, o tocá una mesa y después el lugar donde va.</p>
        <button className="btn-primario px-5" onClick={onListo}>Listo</button>
      </div>

      <PestanasSector sectores={sectores} activo={sectorActivo?.id ?? ""} onElegir={(id) => { setActivo(id); setRenombrar(null); }}
        extra={nuevoSector === null && (
          <button className="flex shrink-0 items-center gap-1 rounded-full border border-dashed border-suave/50 px-4 py-2 text-sm font-bold text-suave hover:bg-papel"
            onClick={() => setNuevoSector("")}>
            <Plus aria-hidden size={16} /> Sector
          </button>
        )} />

      {nuevoSector !== null && (
        <form className="tarjeta mb-3 flex flex-wrap items-center gap-2 p-3" onSubmit={(e) => { e.preventDefault(); crearSector(); }}>
          <label className="text-sm font-semibold" htmlFor="nuevo-sector">Nombre del sector</label>
          <input id="nuevo-sector" className="campo min-w-0 flex-1" maxLength={40} autoFocus value={nuevoSector}
            placeholder="Salón, Vereda, Terraza…" onChange={(e) => setNuevoSector(e.target.value)} />
          <button className="btn-primario px-4" type="submit">Crear</button>
          {sectores.length > 0 && <button type="button" className="text-sm text-suave underline" onClick={() => setNuevoSector(null)}>Cancelar</button>}
        </form>
      )}

      {sectorActivo && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          {renombrar === null ? (
            <>
              <button className="inline-flex items-center gap-1 rounded-full border border-borde bg-papel px-3 py-1.5 font-semibold" onClick={() => setRenombrar(sectorActivo.nombre)}>
                <Pencil aria-hidden size={14} /> Cambiar nombre
              </button>
              <button className="inline-flex items-center gap-1 rounded-full border border-borde bg-papel px-3 py-1.5 font-semibold text-frutilla-osc" onClick={borrarSector}>
                <Trash2 aria-hidden size={14} /> Borrar sector
              </button>
            </>
          ) : (
            <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); renombrarSector(); }}>
              <input aria-label="Nuevo nombre del sector" className="campo w-48" maxLength={40} autoFocus value={renombrar} onChange={(e) => setRenombrar(e.target.value)} />
              <button className="btn-primario px-4" type="submit">Guardar</button>
              <button type="button" className="text-suave underline" onClick={() => setRenombrar(null)}>Cancelar</button>
            </form>
          )}
        </div>
      )}

      {error && <p role="alert" className="mb-3 rounded-xl bg-rubor px-3 py-2 text-sm text-frutilla-osc">{error}</p>}

      <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
        <div className="tarjeta overflow-auto p-3">
          <div ref={grilla} onClick={tocarGrilla} className={`relative ${elegida ? "cursor-crosshair" : ""}`}
            style={{
              width: cols * CELDA, height: fils * CELDA,
              backgroundImage: "radial-gradient(circle, var(--color-borde) 2px, transparent 2px)",
              backgroundSize: `${CELDA}px ${CELDA}px`, backgroundPosition: `${CELDA / 2 - 1}px ${CELDA / 2 - 1}px`,
            }}>
            {!sectorActivo && <p className="absolute inset-0 grid place-items-center p-6 text-center text-suave">Creá un sector para empezar a armar el plano.</p>}
            {enSector.map((m) => (
              <button key={m.id} aria-label={`${etiquetaMesa(m)}${elegida === m.id ? " (elegida)" : ""}`} aria-pressed={elegida === m.id}
                onPointerDown={alApretar(m.id)} onPointerMove={alMover} onPointerUp={alSoltar} onPointerCancel={() => { arrastre.current = null; setFantasma(null); }}
                onClick={(e) => { if (e.detail === 0) setElegida((x) => (x === m.id ? null : m.id)); }}
                className={`absolute flex touch-none select-none items-center justify-center border-2 flex-col border-frutilla/70 bg-papel font-titulo text-lg leading-none shadow-sm ${m.forma === "redonda" ? "rounded-full" : "rounded-xl"} ${elegida === m.id ? "z-10 ring-4 ring-frutilla/50" : ""} ${fantasma?.id === m.id ? "opacity-30" : ""}`}
                style={{ left: m.pos_x! * CELDA + 3, top: m.pos_y! * CELDA + 3, width: CELDA - 6, height: CELDA - 6, cursor: "grab" }}>
                {m.numero}
                {m.nombre && <span className="mt-0.5 block max-w-full truncate px-0.5 font-sans text-[9px] font-semibold text-suave">{m.nombre}</span>}
              </button>
            ))}
            {fantasma && (
              <div aria-hidden className={`pointer-events-none absolute border-2 border-dashed border-frutilla bg-rubor/70 ${todas.find((m) => m.id === fantasma.id)?.forma === "redonda" ? "rounded-full" : "rounded-xl"}`}
                style={{ left: fantasma.x * CELDA + 3, top: fantasma.y * CELDA + 3, width: CELDA - 6, height: CELDA - 6 }} />
            )}
          </div>
        </div>

        <aside className="space-y-4">
          {mesa ? (
            <div className="tarjeta p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-titulo text-xl">{etiquetaMesa(mesa)}</h3>
                <button aria-label="Dejar de elegir" className="h-8 w-8 rounded-full border border-borde" onClick={() => setElegida(null)}><X aria-hidden size={16} className="mx-auto" /></button>
              </div>
              <form key={mesa.id} className="mt-3 space-y-3" onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const numero = Number(f.get("numero"));
                const nombre = String(f.get("nombre") ?? "").trim() || null;
                if (!Number.isInteger(numero) || numero < 1) return setError("El número tiene que ser 1 o más.");
                guardar(mesa.id, { numero, nombre }).then((ok) => { if (ok) { setAviso("Guardado ✓"); setTimeout(() => setAviso(""), 2500); } });
              }}>
                <div className="grid grid-cols-[5rem_1fr] gap-2">
                  <label className="text-sm font-semibold">Número
                    <input name="numero" type="number" min={1} className="campo mt-1 w-full" defaultValue={mesa.numero} />
                  </label>
                  <label className="text-sm font-semibold">Nombre (opcional)
                    <input name="nombre" maxLength={30} className="campo mt-1 w-full" placeholder="Ventana, Barra…" defaultValue={mesa.nombre ?? ""} />
                  </label>
                </div>
                <button className="btn-primario w-full" type="submit">Guardar número y nombre</button>
                {aviso && <p role="status" className="text-center text-sm font-semibold text-menta">{aviso}</p>}
              </form>
              <p className="mt-4 text-sm font-semibold">Forma</p>
              <div className="mt-1 grid grid-cols-2 gap-2">
                {(["cuadrada", "redonda"] as const).map((f) => (
                  <button key={f} aria-pressed={mesa.forma === f} onClick={() => guardar(mesa.id, { forma: f })}
                    className={`flex items-center justify-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-bold capitalize ${mesa.forma === f ? "border-frutilla bg-frutilla text-white" : "border-borde bg-papel"}`}>
                    {f === "cuadrada" ? <Square aria-hidden size={16} /> : <Circle aria-hidden size={16} />} {f}
                  </button>
                ))}
              </div>
              {enPlano(mesa) ? (
                <button className="mt-4 w-full text-sm text-frutilla-osc underline" onClick={() => { guardar(mesa.id, { sector_id: null, pos_x: null, pos_y: null }); setElegida(null); }}>
                  Sacar del plano
                </button>
              ) : (
                <p className="mt-4 text-sm text-suave">Tocá un lugar del plano para ubicarla.</p>
              )}
            </div>
          ) : (
            <p className="tarjeta p-4 text-sm text-suave">Tocá una mesa para cambiarle la forma, el número o el nombre.</p>
          )}

          <div className="tarjeta p-4">
            <h3 className="font-semibold">Mesas sin ubicar {sinUbicar.length > 0 && <span className="text-suave">({sinUbicar.length})</span>}</h3>
            {sinUbicar.length === 0
              ? <p className="mt-1 text-sm text-suave">Todas las mesas están en el plano.</p>
              : <p className="mt-1 text-xs text-suave">Arrastralas al plano o tocalas y después tocá su lugar.</p>}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {sinUbicar.map((m) => (
                <button key={m.id} aria-label={`${etiquetaMesa(m)}, sin ubicar`} aria-pressed={elegida === m.id}
                  onPointerDown={alApretar(m.id)} onPointerMove={alMover} onPointerUp={alSoltar} onPointerCancel={() => { arrastre.current = null; setFantasma(null); }}
                onClick={(e) => { if (e.detail === 0) setElegida((x) => (x === m.id ? null : m.id)); }}
                  className={`flex h-11 w-11 touch-none select-none items-center justify-center border-2 border-frutilla/70 bg-papel font-titulo ${m.forma === "redonda" ? "rounded-full" : "rounded-lg"} ${elegida === m.id ? "ring-4 ring-frutilla/50" : ""}`}>
                  {m.numero}
                </button>
              ))}
            </div>
            <form className="mt-3 flex items-center gap-2 border-t border-borde pt-3" onSubmit={(e) => { e.preventDefault(); agregarMesa(); }}>
              <input aria-label="Número de la mesa nueva" type="number" min={1} className="campo w-24" placeholder={String(proximo)}
                value={nuevoNumero} onChange={(e) => setNuevoNumero(e.target.value)} />
              <button className="btn-secundario flex-1 px-3" type="submit"><Plus aria-hidden size={16} /> Mesa nueva</button>
            </form>
          </div>
        </aside>
      </div>
    </div>
  );
}
