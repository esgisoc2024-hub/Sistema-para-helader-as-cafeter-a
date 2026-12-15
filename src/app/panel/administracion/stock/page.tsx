"use client";
// Stock y recetas (plan PRO): insumos con mínimo, recetas que descuentan al vender, compras que suman stock
// y crean el gasto, conteos, historial y pedido al proveedor por WhatsApp. Usa el color del local.
import { useCallback, useEffect, useMemo, useState } from "react";
import { MessageCircle, Plus, ShoppingCart, X } from "lucide-react";
import { usePanel } from "@/components/PanelContexto";
import { supabase } from "@/lib/supabase";
import { estiloMarca } from "@/lib/color";
import { mensajeError, precio } from "@/lib/formato";
import { hoyISO, type Proveedor } from "@/lib/administracion";
import {
  TIPO_MOV, UNIDADES, bajo, cantidad, corto, enlacePedido, mensajePedido, sugerido,
  type Insumo, type Movimiento, type Receta, type Unidad,
} from "@/lib/stock";

type Producto = { id: string; nombre: string; precio: number };
type Pestana = "insumos" | "recetas" | "historial";

export default function Stock() {
  const { negocio } = usePanel();
  const [insumos, setInsumos] = useState<Insumo[] | null>(null);
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [recetas, setRecetas] = useState<Receta[]>([]);
  const [pestana, setPestana] = useState<Pestana>("insumos");
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [editando, setEditando] = useState<Insumo | "nuevo" | null>(null);
  const [contando, setContando] = useState<Insumo | null>(null);
  const [comprando, setComprando] = useState(false);
  const [pidiendo, setPidiendo] = useState<string | null>(null); // proveedor_id o "sin"

  const cargar = useCallback(async () => {
    const sb = supabase();
    const [i, p, pr, r] = await Promise.all([
      sb.from("insumos").select("*").order("nombre"),
      sb.rpc("resumen_proveedores"),
      sb.from("productos").select("id,nombre,precio").order("nombre"),
      sb.from("recetas").select("producto_id,insumo_id,cantidad"),
    ]);
    if (i.error) return setError(mensajeError(i.error));
    setInsumos((i.data ?? []) as Insumo[]);
    setProveedores((p.data ?? []) as Proveedor[]);
    setProductos((pr.data ?? []) as Producto[]);
    setRecetas((r.data ?? []) as Receta[]);
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const bajos = useMemo(() => (insumos ?? []).filter((i) => i.activo && bajo(i)), [insumos]);
  const porProveedor = useMemo(() => {
    const m = new Map<string, Insumo[]>();
    for (const i of bajos) { const k = i.proveedor_id ?? "sin"; m.set(k, [...(m.get(k) ?? []), i]); }
    return [...m.entries()];
  }, [bajos]);
  const nombreProv = (id: string) => proveedores.find((p) => p.id === id)?.nombre ?? "Sin proveedor";
  const listo = (t: string) => { setAviso(t); setTimeout(() => setAviso(""), 3500); cargar(); };

  if (!insumos) return error ? <p role="alert" className="rounded-2xl bg-rubor p-3 text-sm text-frutilla-osc">{error}</p> : <p className="text-suave">Cargando…</p>;

  return (
    <div className="space-y-6" style={estiloMarca(negocio.color)}>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="sobre-fondo mr-auto font-titulo text-3xl">Stock y recetas</h1>
        <button className="btn-secundario inline-flex items-center gap-2" onClick={() => setComprando(true)} disabled={!insumos.length}>
          <ShoppingCart size={16} /> Registrar compra
        </button>
        <button className="btn-primario inline-flex items-center gap-2" onClick={() => setEditando("nuevo")}><Plus size={16} /> Nuevo insumo</button>
      </div>
      {aviso && <p role="status" className="rounded-2xl bg-menta/15 p-3 text-sm font-bold text-menta">{aviso}</p>}
      {error && <p role="alert" className="rounded-2xl bg-rubor p-3 text-sm text-frutilla-osc">{error}</p>}

      {bajos.length > 0 && (
        <section className="tarjeta border-2 !border-frutilla p-4">
          <p className="font-extrabold text-frutilla-osc">⚠️ {bajos.length === 1 ? "1 insumo está" : `${bajos.length} insumos están`} en el mínimo o menos</p>
          <ul className="mt-2 space-y-2">
            {porProveedor.map(([prov, lista]) => (
              <li key={prov} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="min-w-0 flex-1"><b>{prov === "sin" ? "Sin proveedor" : nombreProv(prov)}:</b> {lista.map((i) => `${i.nombre} (${cantidad(i.stock, i.unidad)})`).join(", ")}</span>
                <button onClick={() => setPidiendo(prov)} className="inline-flex items-center gap-1.5 rounded-full bg-frutilla px-3 py-1.5 font-bold text-white">
                  <MessageCircle size={15} /> Pedir por WhatsApp
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div role="tablist" className="flex w-fit gap-1 rounded-full border border-borde bg-papel p-1 text-sm font-bold">
        {(["insumos", "recetas", "historial"] as Pestana[]).map((p) => (
          <button key={p} role="tab" aria-selected={pestana === p} onClick={() => setPestana(p)}
            className={`rounded-full px-4 py-1.5 ${pestana === p ? "bg-frutilla text-white" : ""}`}>
            {p === "insumos" ? "Insumos" : p === "recetas" ? "Recetas" : "Historial"}
          </button>
        ))}
      </div>

      {pestana === "insumos" && (
        <section className="tarjeta min-w-0 p-5">
          {insumos.length === 0 ? (
            <p className="rounded-2xl bg-crema p-4 text-sm text-suave">
              Cargá lo que comprás para preparar tus productos: queso, harina, leche, cajas, vasos… Con un mínimo, te avisamos cuando se está por terminar.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-sm">
                <thead><tr className="text-left text-xs uppercase tracking-wide text-suave">
                  <th className="py-2 pr-2 font-extrabold">Insumo</th><th className="py-2 pr-2 font-extrabold">Hay</th>
                  <th className="py-2 pr-2 font-extrabold">Mínimo</th><th className="py-2 pr-2 font-extrabold">Costo</th><th className="py-2 font-extrabold" />
                </tr></thead>
                <tbody>
                  {insumos.map((i) => (
                    <tr key={i.id} className={`border-t border-borde ${i.activo ? "" : "opacity-50"}`}>
                      <td className="py-2.5 pr-2">
                        <button className="text-left font-bold underline decoration-borde underline-offset-4" onClick={() => setEditando(i)}>{i.nombre}</button>
                        <span className="block text-xs text-suave">{i.proveedor_id ? nombreProv(i.proveedor_id) : "Sin proveedor"}</span>
                      </td>
                      <td className={`py-2.5 pr-2 font-extrabold ${bajo(i) || Number(i.stock) < 0 ? "text-frutilla-osc" : ""}`}>
                        {cantidad(i.stock, i.unidad)}{bajo(i) && <span className="ml-2 rounded-full bg-rubor px-2 py-0.5 text-xs">Bajo</span>}
                      </td>
                      <td className="py-2.5 pr-2">{Number(i.minimo) > 0 ? cantidad(i.minimo, i.unidad) : "—"}</td>
                      <td className="py-2.5 pr-2">{precio(i.costo)} <span className="text-xs text-suave">/ {corto(i.unidad)}</span></td>
                      <td className="py-2.5 text-right"><button className="rounded-full border border-borde bg-papel px-3 py-1.5 font-bold" onClick={() => setContando(i)}>Contar / ajustar</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {pestana === "recetas" && <Recetas productos={productos} insumos={insumos} recetas={recetas} onGuardada={listo} onError={setError} />}
      {pestana === "historial" && <Historial insumos={insumos} />}

      {editando && <FichaInsumo insumo={editando === "nuevo" ? null : editando} proveedores={proveedores} onCerrar={() => setEditando(null)}
        onGuardado={(t) => { setEditando(null); listo(t); }} />}
      {contando && <Contar insumo={contando} onCerrar={() => setContando(null)} onGuardado={(t) => { setContando(null); listo(t); }} />}
      {comprando && <Compra insumos={insumos} proveedores={proveedores} onCerrar={() => setComprando(false)} onGuardada={(t) => { setComprando(false); listo(t); }} />}
      {pidiendo && <Pedido local={negocio.nombre} proveedor={proveedores.find((p) => p.id === pidiendo) ?? null}
        items={bajos.filter((i) => (i.proveedor_id ?? "sin") === pidiendo)} onCerrar={() => setPidiendo(null)} />}
    </div>
  );
}

function Panel({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-tinta/30" onClick={onCerrar}>
      <aside role="dialog" aria-label={titulo} onClick={(e) => e.stopPropagation()} className="flex h-full w-full max-w-md flex-col overflow-y-auto bg-crema p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-titulo text-2xl">{titulo}</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-borde bg-papel"><X size={18} /></button>
        </div>
        <div className="mt-4">{children}</div>
      </aside>
    </div>
  );
}

const Falla = ({ e }: { e: string }) => (e ? <p role="alert" className="rounded-2xl bg-rubor p-3 text-sm text-frutilla-osc">{e}</p> : null);

function FichaInsumo({ insumo, proveedores, onCerrar, onGuardado }: {
  insumo: Insumo | null; proveedores: Proveedor[]; onCerrar: () => void; onGuardado: (t: string) => void;
}) {
  const { negocio } = usePanel();
  const [nombre, setNombre] = useState(insumo?.nombre ?? "");
  const [unidad, setUnidad] = useState<Unidad>(insumo?.unidad ?? "unidad");
  const [minimo, setMinimo] = useState(insumo ? String(Number(insumo.minimo)) : "");
  const [costo, setCosto] = useState(insumo ? String(Number(insumo.costo)) : "");
  const [proveedor, setProveedor] = useState(insumo?.proveedor_id ?? "");
  const [inicial, setInicial] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true); setError("");
    const datos = { nombre: nombre.trim(), unidad, minimo: Number(minimo || 0), costo: Number(costo || 0), proveedor_id: proveedor || null };
    const sb = supabase();
    if (insumo) {
      const { error } = await sb.from("insumos").update({ ...datos, actualizado_at: new Date().toISOString() }).eq("id", insumo.id);
      setGuardando(false);
      if (error) return setError(mensajeError(error));
      return onGuardado(`Guardado: ${datos.nombre}.`);
    }
    const { data, error } = await sb.from("insumos").insert({ ...datos, negocio_id: negocio.id }).select("id").single();
    if (error) { setGuardando(false); return setError(String(error.message).includes("insumos_nombre") ? "Ya tenés un insumo con ese nombre." : mensajeError(error)); }
    if (Number(inicial) > 0) await sb.rpc("stock_ajustar", { p_insumo: data.id, p_cantidad: Number(inicial), p_es_conteo: true, p_nota: "Stock inicial" });
    setGuardando(false);
    onGuardado(`Agregado: ${datos.nombre}.`);
  }

  async function borrar() {
    if (!insumo || !confirm(`¿Borrar ${insumo.nombre}? Se quita de las recetas y se pierde su historial.`)) return;
    const { error } = await supabase().from("insumos").delete().eq("id", insumo.id);
    if (error) return setError(mensajeError(error));
    onGuardado(`Borrado: ${insumo.nombre}.`);
  }

  return (
    <Panel titulo={insumo ? insumo.nombre : "Nuevo insumo"} onCerrar={onCerrar}>
      <form onSubmit={guardar} className="space-y-3">
        <label className="block"><span className="etiqueta">Nombre</span>
          <input required maxLength={80} className="campo" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Queso muzzarella" /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="etiqueta">Se mide en</span>
            <select className="campo" value={unidad} onChange={(e) => setUnidad(e.target.value as Unidad)}>
              {UNIDADES.map((u) => <option key={u.id} value={u.id}>{u.texto}</option>)}
            </select></label>
          <label className="block"><span className="etiqueta">Costo por {corto(unidad)} ($)</span>
            <input type="number" min={0} step="any" inputMode="decimal" className="campo" value={costo} onChange={(e) => setCosto(e.target.value)} /></label>
          <label className="block"><span className="etiqueta">Avisame con menos de</span>
            <input type="number" min={0} step="any" inputMode="decimal" className="campo" value={minimo} onChange={(e) => setMinimo(e.target.value)} placeholder={`Ej: 2 ${corto(unidad)}`} /></label>
          {!insumo && <label className="block"><span className="etiqueta">Cuánto hay hoy</span>
            <input type="number" min={0} step="any" inputMode="decimal" className="campo" value={inicial} onChange={(e) => setInicial(e.target.value)} /></label>}
        </div>
        <label className="block"><span className="etiqueta">Proveedor</span>
          <select className="campo" value={proveedor} onChange={(e) => setProveedor(e.target.value)}>
            <option value="">Sin proveedor</option>
            {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select></label>
        <Falla e={error} />
        <button className="btn-primario w-full" disabled={guardando}>{guardando ? "Guardando…" : insumo ? "Guardar" : "Agregar insumo"}</button>
        {insumo && <button type="button" onClick={borrar} className="w-full text-sm text-suave underline">Borrar insumo</button>}
      </form>
    </Panel>
  );
}

function Contar({ insumo, onCerrar, onGuardado }: { insumo: Insumo; onCerrar: () => void; onGuardado: (t: string) => void }) {
  const [modo, setModo] = useState<"conteo" | "merma">("conteo");
  const [valor, setValor] = useState("");
  const [nota, setNota] = useState("");
  const [error, setError] = useState("");

  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const n = Number(valor);
    const { data, error } = await supabase().rpc("stock_ajustar", {
      p_insumo: insumo.id, p_cantidad: modo === "conteo" ? n : -n, p_es_conteo: modo === "conteo", p_nota: nota.trim() || null,
    });
    if (error) return setError(mensajeError(error));
    onGuardado(`${insumo.nombre}: ahora hay ${cantidad(Number(data), insumo.unidad)}.`);
  }

  return (
    <Panel titulo={insumo.nombre} onCerrar={onCerrar}>
      <p className="text-sm text-suave">Según el sistema hay <b>{cantidad(insumo.stock, insumo.unidad)}</b>.</p>
      <div className="mt-3 flex gap-1 rounded-full border border-borde bg-papel p-1 text-sm font-bold">
        {([["conteo", "Conté y hay…"], ["merma", "Se perdió / rompió"]] as const).map(([m, t]) => (
          <button key={m} type="button" onClick={() => setModo(m)} className={`flex-1 rounded-full px-3 py-1.5 ${modo === m ? "bg-frutilla text-white" : ""}`}>{t}</button>
        ))}
      </div>
      <form onSubmit={guardar} className="mt-3 space-y-3">
        <label className="block"><span className="etiqueta">{modo === "conteo" ? "Cuánto hay" : "Cuánto se perdió"} ({corto(insumo.unidad)})</span>
          <input required autoFocus type="number" min={0} step="any" inputMode="decimal" className="campo" value={valor} onChange={(e) => setValor(e.target.value)} /></label>
        <label className="block"><span className="etiqueta">Nota (opcional)</span>
          <input maxLength={200} className="campo" value={nota} onChange={(e) => setNota(e.target.value)} placeholder={modo === "conteo" ? "Ej: conteo del lunes" : "Ej: se cortó la cadena de frío"} /></label>
        <Falla e={error} />
        <button className="btn-primario w-full" disabled={!valor || (modo === "merma" && Number(valor) <= 0)}>Guardar</button>
      </form>
    </Panel>
  );
}

function Compra({ insumos, proveedores, onCerrar, onGuardada }: {
  insumos: Insumo[]; proveedores: Proveedor[]; onCerrar: () => void; onGuardada: (t: string) => void;
}) {
  const [proveedor, setProveedor] = useState("");
  const [fecha, setFecha] = useState(hoyISO());
  const [filas, setFilas] = useState<Record<string, { cantidad: string; costo: string }>>({});
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const activos = insumos.filter((i) => i.activo);
  const visibles = proveedor ? [...activos].sort((a, b) => Number(b.proveedor_id === proveedor) - Number(a.proveedor_id === proveedor)) : activos;
  const elegidos = Object.entries(filas).filter(([, f]) => Number(f.cantidad) > 0);
  const total = elegidos.reduce((s, [id, f]) => s + Number(f.cantidad) * Number(f.costo || insumos.find((i) => i.id === id)?.costo || 0), 0);
  const cambiar = (id: string, k: "cantidad" | "costo", v: string) => setFilas((x) => ({ ...x, [id]: { ...(x[id] ?? { cantidad: "", costo: "" }), [k]: v } }));

  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError(""); setGuardando(true);
    const { error } = await supabase().rpc("stock_compra", {
      p_proveedor: proveedor || null, p_fecha: fecha,
      p_items: elegidos.map(([id, f]) => ({ insumo_id: id, cantidad: Number(f.cantidad), costo: f.costo === "" ? null : Number(f.costo) })),
    });
    setGuardando(false);
    if (error) return setError(mensajeError(error));
    onGuardada(total > 0 ? `Compra guardada: se sumó al stock y quedó en Cuentas por pagar (${precio(total)}).` : "Compra guardada: se sumó al stock.");
  }

  return (
    <Panel titulo="Registrar compra" onCerrar={onCerrar}>
      <form onSubmit={guardar} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="etiqueta">Proveedor</span>
            <select className="campo" value={proveedor} onChange={(e) => setProveedor(e.target.value)}>
              <option value="">Sin proveedor</option>
              {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select></label>
          <label className="block"><span className="etiqueta">Fecha</span>
            <input type="date" className="campo" value={fecha} onChange={(e) => setFecha(e.target.value)} /></label>
        </div>
        <p className="text-xs text-suave">Completá solo lo que trajo. Si cambió el precio, poné el costo nuevo por unidad.</p>
        <ul className="divide-y divide-borde rounded-2xl bg-papel px-3">
          {visibles.map((i) => (
            <li key={i.id} className="flex items-center gap-2 py-2 text-sm">
              <span className="min-w-0 flex-1"><b>{i.nombre}</b><span className="block text-xs text-suave">hay {cantidad(i.stock, i.unidad)}</span></span>
              <input aria-label={`Cantidad de ${i.nombre}`} type="number" min={0} step="any" inputMode="decimal" placeholder={corto(i.unidad)}
                className="w-20 rounded-xl border border-borde bg-papel px-2 py-1.5 text-right" value={filas[i.id]?.cantidad ?? ""} onChange={(e) => cambiar(i.id, "cantidad", e.target.value)} />
              <input aria-label={`Costo de ${i.nombre}`} type="number" min={0} step="any" inputMode="decimal" placeholder={`$ ${Number(i.costo)}`}
                className="w-24 rounded-xl border border-borde bg-papel px-2 py-1.5 text-right" value={filas[i.id]?.costo ?? ""} onChange={(e) => cambiar(i.id, "costo", e.target.value)} />
            </li>
          ))}
        </ul>
        <p className="text-right font-extrabold">Total: {precio(total)}</p>
        <Falla e={error} />
        <button className="btn-primario w-full" disabled={!elegidos.length || guardando}>{guardando ? "Guardando…" : "Guardar compra"}</button>
      </form>
    </Panel>
  );
}

function Pedido({ local, proveedor, items, onCerrar }: { local: string; proveedor: Proveedor | null; items: Insumo[]; onCerrar: () => void }) {
  const [cant, setCant] = useState<Record<string, string>>(() => Object.fromEntries(items.map((i) => [i.id, String(sugerido(i))])));
  const lista = items.filter((i) => Number(cant[i.id]) > 0).map((i) => ({ nombre: i.nombre, unidad: i.unidad, cantidad: Number(cant[i.id]) }));
  const texto = mensajePedido(local, lista);
  return (
    <Panel titulo={`Pedido a ${proveedor?.nombre ?? "proveedor"}`} onCerrar={onCerrar}>
      <ul className="divide-y divide-borde rounded-2xl bg-papel px-3">
        {items.map((i) => (
          <li key={i.id} className="flex items-center gap-2 py-2 text-sm">
            <span className="min-w-0 flex-1"><b>{i.nombre}</b><span className="block text-xs text-suave">hay {cantidad(i.stock, i.unidad)} · mínimo {cantidad(i.minimo, i.unidad)}</span></span>
            <input aria-label={`Pedir de ${i.nombre}`} type="number" min={0} step="any" inputMode="decimal"
              className="w-20 rounded-xl border border-borde bg-papel px-2 py-1.5 text-right" value={cant[i.id] ?? ""} onChange={(e) => setCant({ ...cant, [i.id]: e.target.value })} />
            <span className="w-10 text-xs text-suave">{corto(i.unidad)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 whitespace-pre-wrap rounded-2xl bg-papel p-3 text-sm">{texto}</p>
      {!proveedor?.contacto && <p className="mt-2 text-xs text-suave">Este proveedor no tiene WhatsApp cargado: vas a elegir a quién mandarlo.</p>}
      <a href={enlacePedido(proveedor?.contacto ?? null, texto)} target="_blank" rel="noreferrer"
        className={`btn-primario mt-3 inline-flex w-full items-center justify-center gap-2 ${lista.length ? "" : "pointer-events-none opacity-50"}`}>
        <MessageCircle size={18} /> Mandar por WhatsApp
      </a>
    </Panel>
  );
}

function Recetas({ productos, insumos, recetas, onGuardada, onError }: {
  productos: Producto[]; insumos: Insumo[]; recetas: Receta[]; onGuardada: (t: string) => void; onError: (e: string) => void;
}) {
  const [abierto, setAbierto] = useState<Producto | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const costoDe = (pid: string) => recetas.filter((r) => r.producto_id === pid)
    .reduce((s, r) => s + Number(r.cantidad) * Number(insumos.find((i) => i.id === r.insumo_id)?.costo ?? 0), 0);
  const b = busqueda.trim().toLowerCase();
  const visibles = productos.filter((p) => !b || p.nombre.toLowerCase().includes(b));

  return (
    <section className="tarjeta min-w-0 p-5">
      <p className="text-sm text-suave">La receta es opcional. Si un producto tiene receta, al venderlo se descuenta solo del stock y su costo se calcula solo.</p>
      <input className="campo mt-3" placeholder="Buscar producto" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
      <ul className="mt-3 divide-y divide-borde">
        {visibles.map((p) => {
          const rs = recetas.filter((r) => r.producto_id === p.id);
          const costo = costoDe(p.id);
          const margen = rs.length && Number(p.precio) > 0 ? Math.round((1 - costo / Number(p.precio)) * 100) : null;
          return (
            <li key={p.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
              <span className="min-w-0 flex-1">
                <b>{p.nombre}</b>
                <span className="block text-xs text-suave">
                  {rs.length ? rs.map((r) => { const i = insumos.find((x) => x.id === r.insumo_id); return i ? `${cantidad(r.cantidad, i.unidad)} ${i.nombre}` : ""; }).join(" + ") : "Sin receta"}
                </span>
              </span>
              {margen !== null && <span className="text-xs text-suave">costo {precio(costo)} · deja {margen}%</span>}
              <button className="rounded-full border border-borde bg-papel px-3 py-1.5 font-bold" onClick={() => { onError(""); setAbierto(p); }}>{rs.length ? "Editar receta" : "Cargar receta"}</button>
            </li>
          );
        })}
      </ul>
      {abierto && <EditarReceta producto={abierto} insumos={insumos} receta={recetas.filter((r) => r.producto_id === abierto.id)}
        onCerrar={() => setAbierto(null)} onGuardada={(t) => { setAbierto(null); onGuardada(t); }} />}
    </section>
  );
}

function EditarReceta({ producto, insumos, receta, onCerrar, onGuardada }: {
  producto: Producto; insumos: Insumo[]; receta: Receta[]; onCerrar: () => void; onGuardada: (t: string) => void;
}) {
  const [filas, setFilas] = useState(receta.map((r) => ({ insumo_id: r.insumo_id, cantidad: String(Number(r.cantidad)) })));
  const [error, setError] = useState("");
  const validas = filas.filter((f) => f.insumo_id && Number(f.cantidad) > 0);
  const costo = validas.reduce((s, f) => s + Number(f.cantidad) * Number(insumos.find((i) => i.id === f.insumo_id)?.costo ?? 0), 0);

  async function guardar() {
    setError("");
    const { error } = await supabase().rpc("receta_guardar", { p_producto: producto.id, p_items: validas.map((f) => ({ insumo_id: f.insumo_id, cantidad: Number(f.cantidad) })) });
    if (error) return setError(mensajeError(error));
    onGuardada(validas.length ? `Receta guardada: ${producto.nombre} cuesta ${precio(costo)}.` : `Receta quitada de ${producto.nombre}.`);
  }

  return (
    <Panel titulo={`Receta: ${producto.nombre}`} onCerrar={onCerrar}>
      <p className="text-sm text-suave">Qué lleva <b>una</b> unidad de {producto.nombre}.</p>
      {insumos.length === 0 ? <p className="mt-3 rounded-2xl bg-papel p-3 text-sm text-suave">Primero cargá tus insumos en la pestaña Insumos.</p> : (
        <div className="mt-3 space-y-2">
          {filas.map((f, n) => {
            const i = insumos.find((x) => x.id === f.insumo_id);
            return (
              <div key={n} className="flex items-center gap-2">
                <select aria-label="Insumo" className="campo flex-1" value={f.insumo_id} onChange={(e) => setFilas(filas.map((x, k) => (k === n ? { ...x, insumo_id: e.target.value } : x)))}>
                  <option value="">Elegí un insumo</option>
                  {insumos.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                </select>
                <input aria-label="Cantidad" type="number" min={0} step="any" inputMode="decimal" className="campo w-24 text-right" value={f.cantidad}
                  onChange={(e) => setFilas(filas.map((x, k) => (k === n ? { ...x, cantidad: e.target.value } : x)))} />
                <span className="w-10 text-xs text-suave">{i ? corto(i.unidad) : ""}</span>
                <button aria-label="Quitar" className="text-suave" onClick={() => setFilas(filas.filter((_, k) => k !== n))}><X size={16} /></button>
              </div>
            );
          })}
          <button className="btn-secundario w-full" onClick={() => setFilas([...filas, { insumo_id: "", cantidad: "" }])}>+ Agregar insumo</button>
        </div>
      )}
      <p className="mt-4 font-extrabold">Costo: {precio(costo)}{Number(producto.precio) > 0 && validas.length > 0 && <span className="font-normal text-suave"> · precio {precio(producto.precio)} · deja {Math.round((1 - costo / Number(producto.precio)) * 100)}%</span>}</p>
      <Falla e={error} />
      <button className="btn-primario mt-3 w-full" onClick={guardar}>Guardar receta</button>
    </Panel>
  );
}

function Historial({ insumos }: { insumos: Insumo[] }) {
  const [movs, setMovs] = useState<Movimiento[] | null>(null);
  const [insumo, setInsumo] = useState("");
  useEffect(() => {
    let q = supabase().from("stock_movimientos").select("id,insumo_id,tipo,cantidad,stock_despues,costo,nota,creado_at").order("creado_at", { ascending: false }).limit(200);
    if (insumo) q = q.eq("insumo_id", insumo);
    q.then(({ data }) => setMovs((data ?? []) as Movimiento[]));
  }, [insumo]);
  return (
    <section className="tarjeta min-w-0 p-5">
      <select aria-label="Filtrar por insumo" className="campo w-full sm:w-64" value={insumo} onChange={(e) => setInsumo(e.target.value)}>
        <option value="">Todos los insumos</option>
        {insumos.map((i) => <option key={i.id} value={i.id}>{i.nombre}</option>)}
      </select>
      {!movs ? <p className="mt-3 text-suave">Cargando…</p> : movs.length === 0 ? <p className="mt-3 rounded-2xl bg-crema p-4 text-sm text-suave">Todavía no hay movimientos.</p> : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead><tr className="text-left text-xs uppercase tracking-wide text-suave">
              <th className="py-2 pr-2 font-extrabold">Cuándo</th><th className="py-2 pr-2 font-extrabold">Insumo</th><th className="py-2 pr-2 font-extrabold">Qué pasó</th>
              <th className="py-2 pr-2 text-right font-extrabold">Cambio</th><th className="py-2 text-right font-extrabold">Quedó</th>
            </tr></thead>
            <tbody>
              {movs.map((m) => {
                const i = insumos.find((x) => x.id === m.insumo_id);
                const u = i?.unidad ?? "unidad";
                return (
                  <tr key={m.id} className="border-t border-borde">
                    <td className="py-2 pr-2 text-suave">{new Date(m.creado_at).toLocaleString("es-AR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
                    <td className="py-2 pr-2 font-bold">{i?.nombre ?? "—"}</td>
                    <td className="py-2 pr-2">{TIPO_MOV[m.tipo]}{m.nota ? <span className="text-suave"> · {m.nota}</span> : ""}</td>
                    <td className={`py-2 pr-2 text-right font-extrabold ${Number(m.cantidad) < 0 ? "text-frutilla-osc" : "text-menta"}`}>{Number(m.cantidad) > 0 ? "+" : ""}{cantidad(m.cantidad, u)}</td>
                    <td className="py-2 text-right">{cantidad(m.stock_despues, u)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
