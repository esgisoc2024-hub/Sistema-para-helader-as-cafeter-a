"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { mensajeError, precio } from "@/lib/formato";
import { usePanel } from "@/components/PanelContexto";
import { DIAS_CORTOS, type Promocion, type TipoPromo } from "@/lib/promos";
import type { Categoria, Producto } from "@/lib/tipos";

// Promociones de la carta: las carga el dueño del local. Valen en la carta por QR, en los pedidos del mozo y en el mostrador.

type Edicion = {
  id?: string; nombre: string; tipo: TipoPromo; valor: string; lleva: number; paga: number;
  aplica: string;              // "p:<id>" producto o "c:<id>" categoría
  dias: number[]; conHorario: boolean; hora_desde: string; hora_hasta: string;
  conFechas: boolean; desde: string; hasta: string; activa: boolean;
};

const NUEVA: Edicion = {
  nombre: "", tipo: "porcentaje", valor: "", lleva: 2, paga: 1, aplica: "", dias: [0, 1, 2, 3, 4, 5, 6],
  conHorario: false, hora_desde: "17:00", hora_hasta: "19:00", conFechas: false, desde: "", hasta: "", activa: true,
};

const TIPOS: { tipo: TipoPromo; titulo: string; ejemplo: string }[] = [
  { tipo: "porcentaje", titulo: "Descuento", ejemplo: "20 % off en submarinos" },
  { tipo: "precio", titulo: "Precio especial", ejemplo: "Cucurucho a $ 3.500" },
  { tipo: "nxm", titulo: "Llevá y pagá menos", ejemplo: "2x1, 3x2" },
];

export default function Promociones() {
  const { negocio } = usePanel();
  const [promos, setPromos] = useState<Promocion[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [editando, setEditando] = useState<Edicion | null>(null);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    const sb = supabase();
    const [pr, p, c] = await Promise.all([
      sb.from("promociones").select("*").order("creado_at", { ascending: false }),
      sb.from("productos").select("*").order("orden").order("nombre"),
      sb.from("categorias").select("*").order("orden").order("nombre"),
    ]);
    setPromos((pr.data ?? []) as Promocion[]); setProductos(p.data ?? []); setCategorias(c.data ?? []);
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const nombreDe = (pr: Promocion) =>
    pr.producto_id ? productos.find((x) => x.id === pr.producto_id)?.nombre ?? "Producto"
                   : `toda la categoría ${categorias.find((x) => x.id === pr.categoria_id)?.nombre ?? ""}`;

  function abrir(pr?: Promocion) {
    setError("");
    if (!pr) return setEditando({ ...NUEVA });
    setEditando({
      id: pr.id, nombre: pr.nombre, tipo: pr.tipo, valor: pr.valor != null ? String(Number(pr.valor)) : "",
      lleva: pr.lleva ?? 2, paga: pr.paga ?? 1,
      aplica: pr.producto_id ? `p:${pr.producto_id}` : `c:${pr.categoria_id}`,
      dias: pr.dias ?? [0, 1, 2, 3, 4, 5, 6],
      conHorario: !!pr.hora_desde, hora_desde: pr.hora_desde?.slice(0, 5) ?? "17:00", hora_hasta: pr.hora_hasta?.slice(0, 5) ?? "19:00",
      conFechas: !!(pr.desde || pr.hasta), desde: pr.desde ?? "", hasta: pr.hasta ?? "", activa: pr.activa,
    });
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!editando) return;
    const ed = editando;
    if (!ed.aplica) return setError("Elegí a qué producto o categoría se aplica.");
    if (ed.dias.length === 0) return setError("Elegí al menos un día.");
    const valor = Number(ed.valor);
    if (ed.tipo === "porcentaje" && !(valor >= 1 && valor <= 90)) return setError("El descuento tiene que ser entre 1 y 90 %.");
    if (ed.tipo === "precio" && !(valor >= 0)) return setError("Poné el precio especial.");
    if (ed.tipo === "nxm" && !(ed.paga < ed.lleva)) return setError("Tienen que pagar menos unidades de las que llevan.");
    const datos = {
      negocio_id: negocio.id,
      nombre: ed.nombre.trim() || sugerirNombre(ed),
      tipo: ed.tipo,
      valor: ed.tipo === "nxm" ? null : valor,
      lleva: ed.tipo === "nxm" ? ed.lleva : null,
      paga: ed.tipo === "nxm" ? ed.paga : null,
      producto_id: ed.aplica.startsWith("p:") ? ed.aplica.slice(2) : null,
      categoria_id: ed.aplica.startsWith("c:") ? ed.aplica.slice(2) : null,
      dias: ed.dias.length === 7 ? null : [...ed.dias].sort(),
      hora_desde: ed.conHorario ? ed.hora_desde : null,
      hora_hasta: ed.conHorario ? ed.hora_hasta : null,
      desde: ed.conFechas && ed.desde ? ed.desde : null,
      hasta: ed.conFechas && ed.hasta ? ed.hasta : null,
      activa: ed.activa,
    };
    setGuardando(true);
    const sb = supabase();
    const { error } = ed.id ? await sb.from("promociones").update(datos).eq("id", ed.id) : await sb.from("promociones").insert(datos);
    setGuardando(false);
    if (error) return setError(mensajeError(error));
    setEditando(null);
    cargar();
  }

  async function cambiarActiva(pr: Promocion) {
    await supabase().from("promociones").update({ activa: !pr.activa }).eq("id", pr.id);
    cargar();
  }
  async function borrar(pr: Promocion) {
    if (!confirm(`¿Borrar la promo “${pr.nombre}”?`)) return;
    await supabase().from("promociones").delete().eq("id", pr.id);
    cargar();
  }

  function sugerirNombre(ed: Edicion) {
    const en = ed.aplica.startsWith("p:") ? productos.find((x) => x.id === ed.aplica.slice(2))?.nombre
                                           : categorias.find((x) => x.id === ed.aplica.slice(2))?.nombre;
    if (ed.tipo === "nxm") return `${ed.lleva}x${ed.paga} en ${en ?? ""}`.trim();
    if (ed.tipo === "porcentaje") return `${ed.valor} % off en ${en ?? ""}`.trim();
    return `${en ?? "Producto"} a precio especial`;
  }

  return (
    <div className="max-w-3xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-titulo text-3xl">Promociones</h1>
          <p className="mt-1 text-suave">Aparecen en tu carta con el precio rebajado y se aplican solas al pedir, en mesas y en el mostrador.</p>
        </div>
        {!editando && <button className="btn-primario" onClick={() => abrir()}>Nueva promo</button>}
      </div>

      {editando && (
        <form onSubmit={guardar} className="tarjeta mt-5 space-y-5 p-5">
          <div role="radiogroup" aria-label="Tipo de promo" className="grid gap-2 sm:grid-cols-3">
            {TIPOS.map((t) => (
              <button key={t.tipo} type="button" role="radio" aria-checked={editando.tipo === t.tipo}
                onClick={() => setEditando({ ...editando, tipo: t.tipo })}
                className={`rounded-2xl border p-3 text-left ${editando.tipo === t.tipo ? "border-choco bg-choco text-white" : "border-borde bg-papel"}`}>
                <b className="block">{t.titulo}</b>
                <span className={`text-sm ${editando.tipo === t.tipo ? "text-white/80" : "text-suave"}`}>{t.ejemplo}</span>
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="etiqueta">Se aplica a</span>
              <select className="campo" value={editando.aplica} onChange={(e) => setEditando({ ...editando, aplica: e.target.value })} required>
                <option value="">Elegí un producto o una categoría…</option>
                <optgroup label="Categorías enteras">
                  {categorias.map((c) => <option key={c.id} value={`c:${c.id}`}>Toda la categoría {c.nombre}</option>)}
                </optgroup>
                <optgroup label="Productos">
                  {productos.map((p) => <option key={p.id} value={`p:${p.id}`}>{p.nombre} ({precio(p.precio)})</option>)}
                </optgroup>
              </select>
            </label>

            {editando.tipo === "porcentaje" && (
              <label className="block">
                <span className="etiqueta">Descuento</span>
                <div className="flex items-center gap-2">
                  <input className="campo" type="number" min={1} max={90} inputMode="numeric" value={editando.valor} required
                    onChange={(e) => setEditando({ ...editando, valor: e.target.value })} placeholder="20" />
                  <span className="font-bold">%</span>
                </div>
              </label>
            )}
            {editando.tipo === "precio" && (
              <label className="block">
                <span className="etiqueta">Precio especial</span>
                <input className="campo" type="number" min={0} inputMode="numeric" value={editando.valor} required
                  onChange={(e) => setEditando({ ...editando, valor: e.target.value })} placeholder="3500" />
              </label>
            )}
            {editando.tipo === "nxm" && (
              <div className="flex items-end gap-3">
                <label className="block flex-1">
                  <span className="etiqueta">Llevan</span>
                  <select className="campo" value={editando.lleva}
                    onChange={(e) => { const lleva = Number(e.target.value); setEditando({ ...editando, lleva, paga: Math.min(editando.paga, lleva - 1) }); }}>
                    {[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
                <label className="block flex-1">
                  <span className="etiqueta">Pagan</span>
                  <select className="campo" value={editando.paga} onChange={(e) => setEditando({ ...editando, paga: Number(e.target.value) })}>
                    {Array.from({ length: editando.lleva - 1 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
              </div>
            )}
          </div>

          <label className="block">
            <span className="etiqueta">Nombre que ve el cliente (opcional)</span>
            <input className="campo" maxLength={60} value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })}
              placeholder={sugerirNombre(editando)} />
          </label>

          <fieldset>
            <legend className="etiqueta">Días</legend>
            <div className="flex flex-wrap gap-1.5">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const on = editando.dias.includes(d);
                return (
                  <button key={d} type="button" aria-pressed={on}
                    onClick={() => setEditando({ ...editando, dias: on ? editando.dias.filter((x) => x !== d) : [...editando.dias, d] })}
                    className={`min-w-12 rounded-full border px-3 py-1.5 text-sm font-bold ${on ? "border-choco bg-choco text-white" : "border-borde bg-papel text-suave"}`}>
                    {DIAS_CORTOS[d]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={editando.conHorario} onChange={(e) => setEditando({ ...editando, conHorario: e.target.checked })} />
                Solo en un horario (happy hour)
              </label>
              {editando.conHorario && (
                <div className="mt-2 flex items-center gap-2">
                  <input className="campo" type="time" value={editando.hora_desde} onChange={(e) => setEditando({ ...editando, hora_desde: e.target.value })} required />
                  <span>a</span>
                  <input className="campo" type="time" value={editando.hora_hasta} onChange={(e) => setEditando({ ...editando, hora_hasta: e.target.value })} required />
                </div>
              )}
            </div>
            <div>
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={editando.conFechas} onChange={(e) => setEditando({ ...editando, conFechas: e.target.checked })} />
                Entre fechas
              </label>
              {editando.conFechas && (
                <div className="mt-2 flex items-center gap-2">
                  <input className="campo" type="date" value={editando.desde} onChange={(e) => setEditando({ ...editando, desde: e.target.value })} />
                  <span>al</span>
                  <input className="campo" type="date" value={editando.hasta} onChange={(e) => setEditando({ ...editando, hasta: e.target.value })} />
                </div>
              )}
            </div>
          </div>

          <label className="flex items-center gap-2 font-semibold">
            <input type="checkbox" checked={editando.activa} onChange={(e) => setEditando({ ...editando, activa: e.target.checked })} />
            Activa
          </label>

          {error && <p role="alert" className="font-semibold text-frutilla-osc">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button className="btn-primario" disabled={guardando}>{guardando ? "Guardando…" : editando.id ? "Guardar cambios" : "Crear promo"}</button>
            <button type="button" className="btn-secundario" onClick={() => setEditando(null)}>Cancelar</button>
          </div>
        </form>
      )}

      <ul className="mt-6 space-y-3">
        {promos.length === 0 && !editando && (
          <li className="tarjeta p-6 text-center text-suave">Todavía no tenés promos. Creá la primera: un 2x1, un happy hour o un precio especial.</li>
        )}
        {promos.map((pr) => (
          <li key={pr.id} className={`tarjeta flex flex-wrap items-center gap-4 p-4 ${pr.activa ? "" : "opacity-60"}`}>
            <span className="shrink-0 rounded-full bg-limon/40 px-3 py-1.5 font-extrabold">
              {pr.tipo === "nxm" ? `${pr.lleva}x${pr.paga}` : pr.tipo === "porcentaje" ? `-${Number(pr.valor)} %` : precio(Number(pr.valor))}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-extrabold">{pr.nombre}</p>
              <p className="text-sm text-suave">{`En ${nombreDe(pr)}. ${cuando(pr)}`}</p>
            </div>
            <div className="flex gap-2">
              <button className="btn-secundario py-2 text-sm" onClick={() => cambiarActiva(pr)}>{pr.activa ? "Pausar" : "Activar"}</button>
              <button className="btn-secundario py-2 text-sm" onClick={() => abrir(pr)}>Editar</button>
              <button className="py-2 text-sm text-suave underline" onClick={() => borrar(pr)}>Borrar</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function cuando(pr: Promocion) {
  const dias = !pr.dias || pr.dias.length === 7 ? "Todos los días" : pr.dias.map((d) => DIAS_CORTOS[d]).join(", ");
  const horario = pr.hora_desde ? `, de ${pr.hora_desde.slice(0, 5)} a ${pr.hora_hasta?.slice(0, 5)}` : "";
  const fmt = (f: string) => f.split("-").reverse().slice(0, 2).join("/");
  const fechas = pr.desde && pr.hasta ? `, del ${fmt(pr.desde)} al ${fmt(pr.hasta)}` : pr.desde ? `, desde el ${fmt(pr.desde)}` : pr.hasta ? `, hasta el ${fmt(pr.hasta)}` : "";
  return `${dias}${horario}${fechas}.${pr.activa ? "" : " Pausada."}`;
}
