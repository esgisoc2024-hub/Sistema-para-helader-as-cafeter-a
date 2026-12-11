"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Bike, MessageCircle, Printer, ShoppingBag, Utensils, Wallet, Zap } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { mensajeError, precio, textoOpciones } from "@/lib/formato";
import { estiloMarca } from "@/lib/color";
import { infoRubro } from "@/lib/rubros";
import { usePanel } from "@/components/PanelContexto";
import { ElegirOpciones, type OpcionCarrito } from "@/components/ElegirOpciones";
import { BotonFacturar } from "@/components/Facturar";
import { NOMBRE_MEDIO, enlaceTicketWhatsapp, imprimirTicketCliente, type VentaCobrada } from "@/lib/ticketCliente";
import type { CartaMostrador, Entrega, MedioPago, ProductoPublico } from "@/lib/tipos";

/* Venta por mostrador: se arma el pedido, se elige si es para comer acá, para llevar o delivery,
 * se aplica un descuento o cupón del Club si hace falta y se cobra con uno o dos medios.
 * Si "Lo prepara la barra/cocina" está activo, el pedido entra a las comandas con su número del día.
 * En los locales con caja (Premium), la caja tiene que estar abierta para vender. */

interface Linea { clave: string; producto: ProductoPublico; cantidad: number; opciones: OpcionCarrito[]; nota: string }
const precioLinea = (l: Linea) => Number(l.producto.precio) + l.opciones.reduce((s, o) => s + Number(o.extra), 0);
const MEDIOS: MedioPago[] = ["efectivo", "qr", "tarjeta", "transferencia"];
const ENTREGAS: { id: Entrega; texto: string; icono: typeof Utensils }[] = [
  { id: "aca", texto: "Come acá", icono: Utensils }, { id: "llevar", texto: "Para llevar", icono: ShoppingBag },
  { id: "delivery", texto: "Delivery", icono: Bike },
];
const PORCENTAJES = [5, 10, 15, 20];
const soloNumeros = (s: string) => Number(s.replace(/\D/g, "")) || 0;

type Descuento = { tipo: "ninguno" } | { tipo: "pct"; valor: number } | { tipo: "monto"; valor: number };
interface Cupon { codigo: string; texto: string }

export default function Mostrador() {
  const { negocio } = usePanel();
  const sector = infoRubro(negocio.rubro).sector;
  const [carta, setCarta] = useState<CartaMostrador | null>(null);
  const [error, setError] = useState("");
  const [categoria, setCategoria] = useState<string | null>(null);
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [eligiendo, setEligiendo] = useState<ProductoPublico | null>(null);
  const [aBarra, setABarra] = useState(true);
  const [cobrando, setCobrando] = useState(false);
  const [listo, setListo] = useState<VentaCobrada | null>(null);

  // Entrega y cliente
  const [entrega, setEntrega] = useState<Entrega>("aca");
  const [cliente, setCliente] = useState({ nombre: "", telefono: "", direccion: "" });
  // Descuento y cupón
  const [verDescuento, setVerDescuento] = useState(false);
  const [descuento, setDescuento] = useState<Descuento>({ tipo: "ninguno" });
  const [motivo, setMotivo] = useState("");
  const [codigoCupon, setCodigoCupon] = useState("");
  const [cupon, setCupon] = useState<Cupon | null>(null);
  const [avisoCupon, setAvisoCupon] = useState("");
  // Pago
  const [medio, setMedio] = useState<MedioPago | null>(null);
  const [dividido, setDividido] = useState(false);
  const [medio2, setMedio2] = useState<MedioPago | null>(null);
  const [monto1, setMonto1] = useState("");
  const [pagaCon, setPagaCon] = useState("");
  // Caja
  const [montoInicial, setMontoInicial] = useState("");
  const [abriendo, setAbriendo] = useState(false);

  const cargar = useCallback(async () => {
    const { data, error } = await supabase().rpc("carta_mostrador");
    if (error) return setError(mensajeError(error));
    const c = data as CartaMostrador;
    setCarta(c);
    setCategoria((actual) => actual ?? c.categorias.find((x) => x.productos.length)?.id ?? null);
  }, []);

  useEffect(() => {
    cargar();
    // La barra puede marcar algo "sin stock" mientras tanto: la carta se refresca sola.
    const t = setInterval(cargar, 30000);
    return () => clearInterval(t);
  }, [cargar]);

  // Recuerda si este mostrador suele mandar los pedidos a la barra.
  useEffect(() => {
    try { if (localStorage.getItem("mostrador-a-barra") === "no") setABarra(false); } catch {}
  }, []);
  function cambiarABarra(v: boolean) {
    setABarra(v);
    try { localStorage.setItem("mostrador-a-barra", v ? "si" : "no"); } catch {}
  }

  const subtotal = lineas.reduce((s, l) => s + precioLinea(l) * l.cantidad, 0);
  const unidades = lineas.reduce((s, l) => s + l.cantidad, 0);
  const montoDescuento = Math.min(subtotal,
    descuento.tipo === "pct" ? Math.round((subtotal * descuento.valor) / 100) : descuento.tipo === "monto" ? descuento.valor : 0);
  const total = subtotal - montoDescuento;

  // Pagos: uno solo, o dos medios donde el segundo paga lo que falta.
  const m1 = dividido ? Math.min(soloNumeros(monto1), total) : total;
  const pagos = (medio ? [{ medio, monto: m1 }] : [])
    .concat(dividido && medio2 && total - m1 > 0 ? [{ medio: medio2, monto: total - m1 }] : [])
    .filter((p) => p.monto > 0);
  const pagoCompleto = total === 0 || (pagos.reduce((s, p) => s + p.monto, 0) === total && (!dividido || pagos.length === 2));
  const efectivo = pagos.find((p) => p.medio === "efectivo")?.monto ?? 0;
  const montoPagaCon = soloNumeros(pagaCon);
  const vuelto = efectivo > 0 && montoPagaCon > 0 ? montoPagaCon - efectivo : null;

  const faltanDatos = entrega === "delivery"
    && (!cliente.nombre.trim() || cliente.telefono.replace(/\D/g, "").length < 8 || !cliente.direccion.trim());
  const cajaCerrada = !!carta?.usa_caja && !carta.caja_abierta;
  const puedeCobrar = lineas.length > 0 && pagoCompleto && !faltanDatos && !cobrando && !(vuelto !== null && vuelto < 0) && !cajaCerrada;

  function agregar(producto: ProductoPublico, opciones: OpcionCarrito[], nota: string) {
    const clave = `${producto.id}|${opciones.map((o) => o.id).sort().join(",")}|${nota}`;
    setLineas((ls) => {
      const existe = ls.find((l) => l.clave === clave);
      if (existe) return ls.map((l) => (l.clave === clave ? { ...l, cantidad: l.cantidad + 1 } : l));
      return [...ls, { clave, producto, cantidad: 1, opciones, nota }];
    });
    setEligiendo(null);
    setError("");
  }
  const tocar = (p: ProductoPublico) => (p.grupos.length > 0 ? setEligiendo(p) : agregar(p, [], ""));

  function cambiarCantidad(clave: string, delta: number) {
    setLineas((ls) => ls.flatMap((l) => {
      if (l.clave !== clave) return [l];
      const cantidad = l.cantidad + delta;
      return cantidad > 0 ? [{ ...l, cantidad }] : [];
    }));
  }

  function limpiar() {
    setLineas([]); setMedio(null); setMedio2(null); setDividido(false); setMonto1(""); setPagaCon(""); setError("");
    setEntrega("aca"); setCliente({ nombre: "", telefono: "", direccion: "" });
    setVerDescuento(false); setDescuento({ tipo: "ninguno" }); setMotivo(""); setCodigoCupon(""); setCupon(null); setAvisoCupon("");
  }

  async function revisarCupon() {
    setAvisoCupon("");
    const { data, error } = await supabase().rpc("club_revisar_cupon", { p_codigo: codigoCupon });
    if (error) return setAvisoCupon(mensajeError(error));
    const r = data as { ok: boolean; motivo?: string; texto?: string; codigo?: string; nombre?: string; sellos?: number; meta?: number };
    if (r.ok) { setCupon({ codigo: r.codigo!, texto: r.texto! + (r.nombre ? ` · ${r.nombre}` : "") }); return; }
    setCupon(null);
    setAvisoCupon(r.motivo === "vencido" ? "Ese cupón ya venció."
      : r.motivo === "incompleta" ? `A ${r.nombre} le faltan sellos (${r.sellos} de ${r.meta}).`
      : "Ese código no existe.");
  }

  async function abrirCaja() {
    setAbriendo(true);
    setError("");
    const { error } = await supabase().rpc("abrir_caja_mostrador", { p_monto_inicial: soloNumeros(montoInicial) });
    setAbriendo(false);
    if (error && !error.message.includes("caja_ya_abierta")) return setError(mensajeError(error));
    setMontoInicial("");
    cargar();
  }

  async function cobrar() {
    if (!puedeCobrar) return;
    setCobrando(true);
    setError("");
    const items = lineas.map((l) => ({ producto_id: l.producto.id, cantidad: l.cantidad, opciones: l.opciones.map((o) => o.id), nota: l.nota }));
    const datosCliente = entrega === "aca" ? null
      : { nombre: cliente.nombre.trim(), telefono: cliente.telefono.trim(), direccion: entrega === "delivery" ? cliente.direccion.trim() : "" };
    const motivoTexto = descuento.tipo === "pct" ? [`${descuento.valor}%`, motivo.trim()].filter(Boolean).join(" ") : motivo.trim();
    const { data, error } = await supabase().rpc("cobrar_mostrador", {
      p_items: items, p_pagos: total === 0 ? [] : pagos, p_a_barra: aBarra, p_entrega: entrega, p_cliente: datosCliente,
      p_descuento: montoDescuento, p_descuento_motivo: montoDescuento > 0 ? motivoTexto || null : null, p_cupon: cupon?.codigo ?? null,
    });
    setCobrando(false);
    if (error) {
      setError(mensajeError(error));
      cargar(); // puede haberse agotado algo o cerrado la caja
      return;
    }
    const r = data as { pedido: string; ticket: number; subtotal: number; descuento: number; total: number };
    setListo({
      pedido: r.pedido,
      ticket: r.ticket, fecha: new Date().toISOString(),
      lineas: lineas.map((l) => ({ cantidad: l.cantidad, nombre: l.producto.nombre,
        detalle: [textoOpciones(l.opciones), l.nota].filter(Boolean).join(" · "), importe: precioLinea(l) * l.cantidad })),
      subtotal: Number(r.subtotal), descuento: Number(r.descuento), total: Number(r.total),
      motivo: [cupon && `Cupón ${cupon.codigo}`, montoDescuento > 0 && motivoTexto].filter(Boolean).join(" · ") || null,
      pagos: total === 0 ? [] : pagos, vuelto, entrega,
      cliente: datosCliente && { nombre: datosCliente.nombre || undefined, telefono: datosCliente.telefono || undefined, direccion: datosCliente.direccion || undefined },
    });
    limpiar();
    cargar(); // actualiza "lo más vendido"
  }

  const categorias = useMemo(() => (carta?.categorias ?? []).filter((c) => c.productos.length), [carta]);
  const masVendidos = useMemo(() => {
    const todos = new Map(categorias.flatMap((c) => c.productos).map((p) => [p.id, p]));
    return (carta?.mas_vendidos ?? []).map((id) => todos.get(id)).filter((p): p is ProductoPublico => !!p);
  }, [carta, categorias]);

  if (!carta) {
    return <p className="tarjeta p-6 text-center text-suave">{error || "Cargando la carta…"}</p>;
  }

  const productos = categorias.find((c) => c.id === categoria)?.productos ?? [];
  const otrosMedios = MEDIOS.filter((m) => m !== medio);
  const boton = (activo: boolean) =>
    `rounded-xl border px-2 py-2.5 text-sm font-bold disabled:opacity-40 ${activo ? "border-frutilla bg-frutilla/10 text-frutilla-osc" : "border-borde bg-papel"}`;

  return (
    <div style={estiloMarca(negocio.color)}>
      <div className="mb-4 flex flex-wrap items-baseline gap-3">
        <h1 className="font-titulo text-2xl">Mostrador</h1>
        <span className="text-sm text-suave">Para comer acá, para llevar o delivery, pagando en el momento</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_400px]">
        {/* Carta */}
        <section aria-label="Productos">
          {masVendidos.length > 0 && (
            <div className="mb-4">
              <p className="etiqueta flex items-center gap-1.5"><Zap aria-hidden size={14} className="text-frutilla" /> Lo más vendido</p>
              <div className="flex flex-wrap gap-2">
                {masVendidos.map((p) => (
                  <button key={p.id} onClick={() => tocar(p)}
                    className="rounded-2xl border border-frutilla/30 bg-frutilla/10 px-3 py-2 text-left text-sm font-bold transition active:scale-95">
                    {p.nombre} <span className="font-extrabold text-frutilla">{precio(p.precio)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <nav aria-label="Categorías" className="mb-3 flex flex-wrap gap-2">
            {categorias.map((c) => (
              <button key={c.id} onClick={() => setCategoria(c.id)} aria-pressed={categoria === c.id}
                className={`rounded-full border px-4 py-2 text-sm font-bold ${categoria === c.id ? "border-choco bg-choco text-white" : "border-borde bg-papel"}`}>
                {c.nombre}
              </button>
            ))}
          </nav>
          {categorias.length === 0 && <p className="tarjeta p-6 text-center text-suave">No hay productos disponibles. Cargalos en “Carta”.</p>}
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {productos.map((p) => (
              <li key={p.id}>
                <button onClick={() => tocar(p)}
                  className="tarjeta flex h-full min-h-24 w-full flex-col justify-between p-3 text-left transition active:scale-95">
                  <span className="font-extrabold leading-snug">{p.nombre}</span>
                  {p.descripcion && <span className="text-xs text-suave">{p.descripcion}</span>}
                  <span className="mt-1 font-extrabold text-frutilla">{precio(p.precio)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Venta */}
        <aside aria-label="Venta actual" className="tarjeta flex flex-col p-4 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto">
          {cajaCerrada && (
            <div className="mb-3 rounded-2xl border border-frutilla/40 bg-frutilla/10 p-3">
              <p className="flex items-center gap-2 font-extrabold text-frutilla-osc"><Wallet aria-hidden size={18} /> La caja está cerrada</p>
              <p className="mt-1 text-sm">Abrila para empezar a vender. Anotá con cuánto efectivo arranca.</p>
              <div className="mt-2 flex gap-2">
                <label htmlFor="monto-inicial" className="sr-only">Efectivo inicial</label>
                <input id="monto-inicial" inputMode="numeric" className="campo py-2" placeholder="$ inicial (ej. 10000)"
                  value={montoInicial} onChange={(e) => setMontoInicial(e.target.value)} />
                <button className="btn-primario shrink-0 py-2" disabled={abriendo} onClick={abrirCaja}>{abriendo ? "Abriendo…" : "Abrir caja"}</button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between">
            <h2 className="font-titulo text-xl">Venta{unidades > 0 && ` · ${unidades}`}</h2>
            {lineas.length > 0 && <button className="text-sm text-suave underline" onClick={limpiar}>Vaciar</button>}
          </div>

          <ul className="mt-2 divide-y divide-borde">
            {lineas.length === 0 && <li className="py-6 text-center text-sm text-suave">Tocá un producto para sumarlo.</li>}
            {lineas.map((l) => (
              <li key={l.clave} className="flex items-center gap-2 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug">{l.producto.nombre}</p>
                  {l.opciones.length > 0 && <p className="text-sm text-choco">{textoOpciones(l.opciones)}</p>}
                  {l.nota && <p className="text-sm italic text-suave">“{l.nota}”</p>}
                  <p className="text-sm">{precio(precioLinea(l) * l.cantidad)}</p>
                </div>
                <button aria-label="Quitar uno" className="h-9 w-9 rounded-full border border-borde" onClick={() => cambiarCantidad(l.clave, -1)}>−</button>
                <span className="w-5 text-center font-semibold">{l.cantidad}</span>
                <button aria-label="Agregar uno" className="h-9 w-9 rounded-full border border-borde" onClick={() => cambiarCantidad(l.clave, 1)}>+</button>
              </li>
            ))}
          </ul>

          <div className="mt-3 space-y-3 border-t border-borde pt-3">
            {/* Cómo se lo lleva */}
            <div>
              <p className="etiqueta">¿Cómo se lo lleva?</p>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="Tipo de venta">
                {ENTREGAS.map((e) => (
                  <button key={e.id} aria-pressed={entrega === e.id} onClick={() => setEntrega(e.id)}
                    className={`${boton(entrega === e.id)} flex flex-col items-center gap-1`}>
                    <e.icono aria-hidden size={18} />{e.texto}
                  </button>
                ))}
              </div>
              {entrega !== "aca" && (
                <div className="mt-2 grid gap-2">
                  <input aria-label="Nombre del cliente" className="campo py-2" maxLength={60}
                    placeholder={entrega === "delivery" ? "Nombre (obligatorio)" : "Nombre (opcional, para llamarlo)"}
                    value={cliente.nombre} onChange={(e) => setCliente({ ...cliente, nombre: e.target.value })} />
                  <input aria-label="WhatsApp del cliente" className="campo py-2" inputMode="tel" maxLength={20}
                    placeholder={entrega === "delivery" ? "WhatsApp (obligatorio)" : "WhatsApp (opcional, para el ticket)"}
                    value={cliente.telefono} onChange={(e) => setCliente({ ...cliente, telefono: e.target.value })} />
                  {entrega === "delivery" && (
                    <input aria-label="Dirección de entrega" className="campo py-2" maxLength={160} placeholder="Dirección, piso, depto y entre calles"
                      value={cliente.direccion} onChange={(e) => setCliente({ ...cliente, direccion: e.target.value })} />
                  )}
                </div>
              )}
            </div>

            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" className="h-5 w-5 accent-current" checked={aBarra} onChange={(e) => cambiarABarra(e.target.checked)} />
              Lo prepara {sector === "Cocina" ? "la cocina" : "la barra"} (se llama por número)
            </label>

            {/* Descuento y cupón */}
            {!verDescuento ? (
              <button className="text-sm font-bold text-frutilla-osc underline" onClick={() => setVerDescuento(true)}>
                + Descuento{carta.club ? " o cupón del Club" : ""}
              </button>
            ) : (
              <div className="rounded-2xl bg-crema p-3">
                <p className="etiqueta">Descuento</p>
                <div className="flex flex-wrap gap-2">
                  {PORCENTAJES.map((p) => {
                    const on = descuento.tipo === "pct" && descuento.valor === p;
                    return <button key={p} aria-pressed={on} className={boton(on)} onClick={() => setDescuento(on ? { tipo: "ninguno" } : { tipo: "pct", valor: p })}>{p}%</button>;
                  })}
                  <input aria-label="Descuento en pesos" inputMode="numeric" className="campo w-28 py-2" placeholder="$ fijo"
                    value={descuento.tipo === "monto" ? String(descuento.valor || "") : ""}
                    onChange={(e) => { const v = soloNumeros(e.target.value); setDescuento(v ? { tipo: "monto", valor: v } : { tipo: "ninguno" }); }} />
                </div>
                <input aria-label="Motivo del descuento" className="campo mt-2 py-2" maxLength={60} placeholder="Motivo (opcional)"
                  value={motivo} onChange={(e) => setMotivo(e.target.value)} />
                {carta.club && (
                  <div className="mt-3">
                    <p className="etiqueta">Cupón o premio del Club</p>
                    <div className="flex gap-2">
                      <input aria-label="Código del cupón" className="campo py-2 uppercase" maxLength={20} placeholder="Código"
                        value={codigoCupon} onChange={(e) => { setCodigoCupon(e.target.value); setCupon(null); setAvisoCupon(""); }} />
                      <button className="btn-secundario shrink-0 py-2" disabled={!codigoCupon.trim()} onClick={revisarCupon}>Revisar</button>
                    </div>
                    {cupon && (
                      <p className="mt-2 text-sm font-bold text-menta">✓ {cupon.texto}. Se canjea al cobrar; aplicá arriba el descuento que corresponda.</p>
                    )}
                    {avisoCupon && <p className="mt-2 text-sm text-frutilla-osc">{avisoCupon}</p>}
                  </div>
                )}
              </div>
            )}

            {/* Totales */}
            <div>
              {montoDescuento > 0 && (
                <>
                  <div className="flex justify-between text-sm"><span>Subtotal</span><span>{precio(subtotal)}</span></div>
                  <div className="flex justify-between text-sm font-bold text-menta"><span>Descuento</span><span>−{precio(montoDescuento)}</span></div>
                </>
              )}
              <div className="flex justify-between font-titulo text-2xl"><span>Total</span><span>{precio(total)}</span></div>
            </div>

            {/* Pago */}
            {total > 0 && (
              <div>
                <div className="flex items-baseline justify-between">
                  <p className="etiqueta">¿Cómo paga?</p>
                  <button className="text-xs font-bold text-suave underline" disabled={lineas.length === 0}
                    onClick={() => { setDividido(!dividido); setMedio2(null); setMonto1(""); }}>
                    {dividido ? "Un solo medio" : "Pagar con dos medios"}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
                  {MEDIOS.map((m) => (
                    <button key={m} onClick={() => { setMedio(m); if (medio2 === m) setMedio2(null); }} aria-pressed={medio === m}
                      disabled={lineas.length === 0} className={boton(medio === m)}>
                      {NOMBRE_MEDIO[m]}
                    </button>
                  ))}
                </div>
                {dividido && medio && (
                  <div className="mt-2 rounded-2xl bg-crema p-3 text-sm">
                    <label className="flex items-center gap-2">
                      <span className="w-28 shrink-0 font-semibold">{NOMBRE_MEDIO[medio]}</span>
                      <input inputMode="numeric" className="campo py-2" placeholder="¿Cuánto paga así?" aria-label={`Monto en ${NOMBRE_MEDIO[medio]}`}
                        value={monto1} onChange={(e) => setMonto1(e.target.value)} />
                    </label>
                    <p className="mt-2 font-semibold">El resto ({precio(Math.max(0, total - m1))}) con:</p>
                    <div className="mt-1 grid grid-cols-3 gap-2">
                      {otrosMedios.map((m) => (
                        <button key={m} aria-pressed={medio2 === m} onClick={() => setMedio2(m)} className={boton(medio2 === m)}>{NOMBRE_MEDIO[m]}</button>
                      ))}
                    </div>
                  </div>
                )}
                {efectivo > 0 && (
                  <div className="mt-2 flex items-center gap-3">
                    <label htmlFor="paga-con" className="shrink-0 text-sm font-semibold">Paga con</label>
                    <input id="paga-con" inputMode="numeric" className="campo py-2" placeholder="Opcional, para el vuelto"
                      value={pagaCon} onChange={(e) => setPagaCon(e.target.value)} />
                  </div>
                )}
                {vuelto !== null && (
                  <p className={`mt-2 text-sm font-bold ${vuelto < 0 ? "text-frutilla-osc" : "text-menta"}`}>
                    {vuelto < 0 ? `Faltan ${precio(-vuelto)}` : `Vuelto: ${precio(vuelto)}`}
                  </p>
                )}
              </div>
            )}

            {error && <p role="alert" className="text-sm text-frutilla-osc">{error}</p>}
            {faltanDatos && lineas.length > 0 && <p className="text-sm text-suave">Para el delivery faltan nombre, WhatsApp y dirección.</p>}
            <button className="btn-primario flex w-full justify-between py-4 text-lg" disabled={!puedeCobrar} onClick={cobrar}>
              <span>{cobrando ? "Cobrando…" : "Cobrar"}</span><span>{precio(total)}</span>
            </button>
          </div>
        </aside>
      </div>

      {eligiendo && <ElegirOpciones producto={eligiendo} onCerrar={() => setEligiendo(null)} onAgregar={agregar} />}

      {listo && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-tinta/40 p-4" onClick={() => setListo(null)}>
          <div role="dialog" aria-modal aria-label="Venta cobrada" onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm animate-entrar rounded-[32px] bg-crema p-6 text-center">
            <p className="text-sm font-semibold uppercase text-suave">
              {listo.pagos.length ? `Cobrado en ${listo.pagos.map((p) => NOMBRE_MEDIO[p.medio]).join(" + ")}` : "Sin cargo"}
            </p>
            <p className="mt-1 font-titulo text-3xl">{precio(listo.total)}</p>
            {listo.vuelto !== null && listo.vuelto > 0 && <p className="mt-1 font-bold text-menta">Vuelto: {precio(listo.vuelto)}</p>}
            <p className="mt-4 text-sm text-suave">Número para el cliente</p>
            <p className="font-titulo text-7xl leading-none text-frutilla">{listo.ticket}</p>
            <p className="mt-3 text-sm text-suave">
              {listo.entrega === "delivery" ? `Delivery para ${listo.cliente?.nombre}.` : ""}{" "}
              {aBarra ? `La comanda ya está en ${sector === "Cocina" ? "la cocina" : "la barra"}.` : listo.entrega === "delivery" ? "Listo para salir." : "Entregado en el momento."}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button className="btn-secundario py-2.5 text-sm" onClick={() => imprimirTicketCliente(listo, { nombre: negocio.nombre, direccion: negocio.direccion })}>
                <Printer aria-hidden size={16} /> Imprimir ticket
              </button>
              <a className="btn-secundario py-2.5 text-sm" target="_blank" rel="noopener noreferrer" href={enlaceTicketWhatsapp(listo, negocio.nombre)}>
                <MessageCircle aria-hidden size={16} /> Por WhatsApp
              </a>
            </div>
            {listo.total > 0 && listo.pedido && (
              <BotonFacturar pedido={listo.pedido} telefono={listo.cliente?.telefono} className="btn-secundario mt-2 w-full py-2.5 text-sm" />
            )}
            <button className="btn-primario mt-3 w-full" autoFocus onClick={() => setListo(null)}>Nueva venta</button>
          </div>
        </div>
      )}
    </div>
  );
}
