"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bike, Clock, Maximize2, MessageCircle, Minimize2, Printer, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { imprimirComandas, textoEntrega } from "@/lib/comandera";
import { numeroWhatsapp } from "@/lib/club";
import { mensajeError } from "@/lib/formato";
import { estiloMarca } from "@/lib/color";
import { infoRubro } from "@/lib/rubros";
import { AjustesComandera, useAjustesComandera } from "@/components/AjustesComandera";
import { hora, minutosDesde, textoOpciones } from "@/lib/formato";
import { usePanel } from "@/components/PanelContexto";
import { StockRapido } from "@/components/StockRapido";
import type { EstadoPedido, Pedido } from "@/lib/tipos";
import { DEMORA_FIJA, ESTACIONES, estacionDe, estacionLista, estacionesDe, guardarFiltro, leerFiltro, semaforo, type Filtro } from "@/lib/cocina";
import { TiemposYEstaciones } from "@/components/TiemposYEstaciones";

const COLUMNAS: { estado: EstadoPedido; titulo: string; siguiente: EstadoPedido; accion: string }[] = [
  { estado: "nuevo", titulo: "Nuevos", siguiente: "preparando", accion: "Empezar" },
  { estado: "preparando", titulo: "Preparando", siguiente: "listo", accion: "Listo" },
  { estado: "listo", titulo: "Para entregar", siguiente: "entregado", accion: "Entregado" },
];

export default function Barra() {
  const { negocio, usuario, suscripcion } = usePanel();
  const pro = (suscripcion?.plan_vigente ?? negocio.plan) === "premium";
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [filtro, setFiltroEstado] = useState<Filtro>("todo");
  const [grande, setGrande] = useState(false);
  const [verTiempos, setVerTiempos] = useState(false);
  const tablero = useRef<HTMLDivElement>(null);
  useEffect(() => { setFiltroEstado(leerFiltro()); }, []);
  useEffect(() => {
    const salir = () => { if (!document.fullscreenElement) setGrande(false); };
    document.addEventListener("fullscreenchange", salir);
    return () => document.removeEventListener("fullscreenchange", salir);
  }, []);
  const estacion = pro && filtro !== "todo" ? filtro : null;
  function elegirFiltro(f: Filtro) { setFiltroEstado(f); guardarFiltro(f); }
  async function alternarGrande() {
    if (grande) { if (document.fullscreenElement) await document.exitFullscreen().catch(() => {}); setGrande(false); return; }
    setGrande(true);
    await tablero.current?.requestFullscreen?.().catch(() => {});
  }
  const [ahora, setAhora] = useState(Date.now());
  const [verStock, setVerStock] = useState(false);
  const [verComandera, setVerComandera] = useState(false);
  const [error, alertaError] = useState("");
  const comandera = useAjustesComandera();
  const sector = infoRubro(negocio.rubro).sector;

  // Comandera automática: imprime los pedidos que entran después de abrir la pantalla (los que ya estaban no).
  const vistos = useRef<Set<string> | null>(null);
  const auto = useRef(comandera);
  auto.current = comandera;

  const cargar = useCallback(async () => {
    const desde = new Date(Date.now() - 12 * 3600 * 1000).toISOString();
    const { data } = await supabase()
      .from("pedidos").select("*, items_pedido(*)")
      .in("estado", ["nuevo", "preparando", "listo"]).gte("creado_at", desde)
      .order("creado_at");
    const lista = (data ?? []) as Pedido[];
    setPedidos(lista);
    if (!data) return;
    // Un pedido sin ítems todavía no se marca como visto: se imprime en la próxima carga, ya completo.
    const completos = lista.filter((p) => (p.items_pedido?.length ?? 0) > 0);
    if (vistos.current === null) { vistos.current = new Set(completos.map((p) => p.id)); return; }
    const nuevos = completos.filter((p) => !vistos.current!.has(p.id));
    nuevos.forEach((p) => vistos.current!.add(p.id));
    const aImprimir = nuevos.filter((p) => p.estado === "nuevo");
    if (auto.current.automatica && aImprimir.length) imprimirComandas(aImprimir, negocio.nombre, auto.current);
  }, [negocio.nombre]);

  useEffect(() => {
    cargar();
    const canal = supabase()
      .channel(`barra-${negocio.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "pedidos", filter: `negocio_id=eq.${negocio.id}` }, () => cargar())
      .subscribe();
    const respaldo = setInterval(cargar, 20000); // por si se corta el tiempo real
    const reloj = setInterval(() => setAhora(Date.now()), 15000);
    return () => { supabase().removeChannel(canal); clearInterval(respaldo); clearInterval(reloj); };
  }, [cargar, negocio.id]);

  // Delivery: "Salió" lo deja en "para entregar" marcado en camino, hasta que se confirma la entrega.
  async function marcarSalio(p: Pedido) {
    setPedidos((l) => l.map((x) => (x.id === p.id ? { ...x, salio_at: new Date().toISOString() } : x)));
    const { error } = await supabase().rpc("marcar_salio", { p_pedido: p.id });
    if (error) { alertaError(mensajeError(error)); cargar(); }
  }
  async function estacionTermino(p: Pedido, e: "cocina" | "barra") {
    setPedidos((l) => l.map((x) => (x.id === p.id ? { ...x, estaciones_listas: [...(x.estaciones_listas ?? []), e] } : x)));
    const { error } = await supabase().rpc("estacion_lista", { p_pedido: p.id, p_estacion: e });
    if (error) alertaError(mensajeError(error));
    cargar();
  }
  async function avanzar(p: Pedido, estado: EstadoPedido) {
    setPedidos((l) => l.map((x) => (x.id === p.id ? { ...x, estado } : x)).filter((x) => x.estado !== "entregado" && x.estado !== "cancelado"));
    await supabase().from("pedidos").update({ estado }).eq("id", p.id);
  }

  const visibles = estacion ? pedidos.filter((p) => estacionesDe(p).includes(estacion)) : pedidos;
  // En qué columna va cada pedido. Con una estación elegida, "Para entregar" incluye lo que esa estación ya terminó.
  const columnaDe = (p: Pedido): EstadoPedido =>
    estacion && p.estado !== "listo" && estacionLista(p, estacion) ? "listo" : p.estado;

  return (
    <div ref={tablero} style={estiloMarca(negocio.color)} className={grande ? "h-full overflow-y-auto bg-crema p-5 text-[1.12rem]" : ""}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className={`font-titulo ${grande ? "text-4xl" : "text-2xl"}`}>{estacion ? ESTACIONES.find((e) => e.id === estacion)?.texto : "Comandas"}</h1>
        <span className="text-sm text-suave">{visibles.length} en curso</span>
        {pro && (
          <div role="tablist" aria-label="Estación" className="flex gap-1 rounded-full border border-borde bg-papel p-1 text-sm font-bold">
            {([["todo", "Todo"], ["cocina", "Cocina"], ["barra", "Barra"]] as [Filtro, string][]).map(([f, t]) => (
              <button key={f} role="tab" aria-selected={filtro === f} onClick={() => elegirFiltro(f)}
                className={`rounded-full px-3.5 py-1.5 ${filtro === f ? "bg-frutilla text-white" : ""}`}>{t}</button>
            ))}
          </div>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          {/* La campanita está siempre activa: la maneja AvisosSalon en todo el panel. */}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-menta/15 px-3 py-2 text-sm font-bold text-menta">
            <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-menta" />Campanita activa
          </span>
          {pro && (
            <button className="btn-secundario py-2 text-sm" onClick={alternarGrande}>
              {grande ? <Minimize2 aria-hidden size={16} /> : <Maximize2 aria-hidden size={16} />} {grande ? "Salir" : "Pantalla grande"}
            </button>
          )}
          {pro && usuario.rol === "duenio" && !grande && (
            <button className="btn-secundario py-2 text-sm" onClick={() => setVerTiempos(true)}><Clock aria-hidden size={16} /> Tiempos y estaciones</button>
          )}
          <button className="btn-secundario py-2 text-sm" onClick={() => setVerComandera(true)}>
            <Printer aria-hidden size={16} /> Comandera
            {comandera.automatica && <span className="rounded-full bg-menta/20 px-2 text-xs text-tinta">automática</span>}
          </button>
          <button className="btn-secundario py-2 text-sm" onClick={() => setVerStock(!verStock)}>
            {verStock ? "Volver a comandas" : "Sin stock"}
          </button>
        </div>
      </div>

      {error && <p role="alert" className="mb-3 text-sm text-frutilla-osc">{error}</p>}
      {verStock ? <StockRapido /> : (
        <div className="grid gap-4 md:grid-cols-3">
          {COLUMNAS.map((col) => {
            const lista = visibles.filter((p) => columnaDe(p) === col.estado);
            return (
              <section key={col.estado} className="rounded-2xl bg-borde/40 p-3">
                <h2 className="mb-3 flex items-center justify-between px-1 font-semibold">
                  {col.titulo}<span className="rounded-full bg-papel px-2 text-sm">{lista.length}</span>
                </h2>
                <ul className="space-y-3">
                  {lista.map((p) => {
                    const espera = minutosDesde(p.creado_at, ahora);
                    const objetivo = pro ? p.minutos_objetivo ?? DEMORA_FIJA : DEMORA_FIJA;
                    const enCurso = col.estado !== "listo";
                    const luz = semaforo(espera, objetivo);
                    const demora = enCurso && (pro ? luz === "rojo" : espera >= DEMORA_FIJA);
                    const estaciones = estacionesDe(p);
                    const items = estacion ? p.items_pedido?.filter((it) => estacionDe(it) === estacion) : p.items_pedido;
                    const otras = estaciones.filter((e) => e !== estacion);
                    const esperandoOtra = estacion && col.estado === "listo" && p.estado !== "listo";
                    return (
                      <li key={p.id} className={`tarjeta p-3 ${demora ? "border-frutilla ring-2 ring-frutilla/30" : ""}`}>
                        <div className="flex items-baseline justify-between gap-2">
                          <p className={`font-titulo ${grande ? "text-3xl" : "text-2xl"}`}>{p.origen === "mostrador" ? `Mostrador · N° ${p.numero_ticket}` : `Mesa ${p.numero_mesa}`}</p>
                          {pro && enCurso ? (
                            <p className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-extrabold text-white ${luz === "verde" ? "bg-menta" : luz === "amarillo" ? "bg-limon" : "bg-frutilla"}`}
                              title={`Objetivo: ${objetivo} min`}>
                              {espera}/{objetivo} min
                            </p>
                          ) : (
                            <p className={`text-sm font-semibold ${demora ? "text-frutilla-osc" : "text-suave"}`}>
                              {espera} min · {hora(p.creado_at)}
                            </p>
                          )}
                        </div>
                        {pro && enCurso && (
                          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-borde" aria-hidden>
                            <div className={`h-full rounded-full ${luz === "verde" ? "bg-menta" : luz === "amarillo" ? "bg-limon" : "bg-frutilla"}`}
                              style={{ width: `${Math.min(100, (espera / objetivo) * 100)}%` }} />
                          </div>
                        )}
                        {pro && estaciones.length > 1 && (
                          <p className="mt-1.5 flex flex-wrap gap-1 text-xs font-bold">
                            {estaciones.map((e) => (
                              <span key={e} className={`rounded-full px-2 py-0.5 ${estacionLista(p, e) || p.estado === "listo" ? "bg-menta/15 text-menta" : "bg-borde text-suave"}`}>
                                {ESTACIONES.find((x) => x.id === e)?.texto} {estacionLista(p, e) || p.estado === "listo" ? "✓" : "…"}
                              </span>
                            ))}
                          </p>
                        )}
                        {p.origen === "mozo" && <p className="text-xs font-semibold uppercase text-suave">cargado por el mozo</p>}
                        {p.origen === "mostrador" && (
                          <p className={`text-xs font-semibold uppercase ${p.entrega === "delivery" ? "text-frutilla-osc" : "text-suave"}`}>
                            {textoEntrega(p.entrega)} · ya cobrado
                          </p>
                        )}
                        {p.origen === "mostrador" && p.cliente_nombre && (
                          <div className="mt-1 rounded-xl bg-crema px-2.5 py-1.5 text-sm">
                            <p className="font-bold">{p.cliente_nombre}{p.cliente_telefono && <span className="font-normal text-suave"> · {p.cliente_telefono}</span>}</p>
                            {p.cliente_direccion && <p>{p.cliente_direccion}</p>}
                          </div>
                        )}
                        {p.entrega === "delivery" && p.salio_at && (
                          <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-menta/15 px-2.5 py-0.5 text-xs font-bold text-menta">
                            <Bike aria-hidden size={14} /> En camino desde las {hora(p.salio_at)}
                          </p>
                        )}
                        <ul className="mt-2 space-y-1.5">
                          {items?.map((it) => (
                            <li key={it.id} className="leading-snug">
                              <span className={`font-semibold ${grande ? "text-xl" : ""}`}>{it.cantidad} × {it.nombre_producto}</span>
                              {it.opciones.length > 0 && <span className="block text-sm text-choco">{textoOpciones(it.opciones)}</span>}
                              {it.nota && <span className="block text-sm italic text-frutilla-osc">“{it.nota}”</span>}
                            </li>
                          ))}
                          {estacion && otras.length > 0 && (
                            <li className="text-xs text-suave">+ lleva {otras.map((e) => ESTACIONES.find((x) => x.id === e)?.texto.toLowerCase()).join(" y ")}</li>
                          )}
                        </ul>
                        <div className="mt-3 flex gap-2">
                          {esperandoOtra ? (
                            <p className="flex-1 rounded-full bg-borde/60 py-2.5 text-center text-sm font-bold text-suave">
                              Esperando {otras.filter((e) => !estacionLista(p, e)).map((e) => ESTACIONES.find((x) => x.id === e)?.texto.toLowerCase()).join(" y ")}
                            </p>
                          ) : estacion && col.estado === "preparando" ? (
                            <button className="btn-primario flex-1 py-2.5" onClick={() => estacionTermino(p, estacion)}>Listo</button>
                          ) : col.estado === "listo" && p.entrega === "delivery" && !p.salio_at ? (
                            <button className="btn-primario flex-1 py-2.5" onClick={() => marcarSalio(p)}><Bike aria-hidden size={18} /> Salió</button>
                          ) : (
                            <button className="btn-primario flex-1 py-2.5" onClick={() => avanzar(p, col.siguiente)}>{col.accion}</button>
                          )}
                          {col.estado === "listo" && p.entrega === "delivery" && p.cliente_telefono && (
                            <a className="btn-secundario px-3.5 py-2.5" target="_blank" rel="noopener noreferrer" title="Avisarle por WhatsApp"
                              aria-label={`Avisarle a ${p.cliente_nombre} por WhatsApp`}
                              href={`https://wa.me/${numeroWhatsapp(p.cliente_telefono)}?text=${encodeURIComponent(`¡Hola ${p.cliente_nombre ?? ""}! Tu pedido N° ${p.numero_ticket} de ${negocio.nombre} ya salió para tu casa.`)}`}>
                              <MessageCircle aria-hidden size={18} />
                            </a>
                          )}
                          <button className="btn-secundario px-3.5 py-2.5" aria-label={`Imprimir comanda de ${p.origen === "mostrador" ? `mostrador ${p.numero_ticket}` : `mesa ${p.numero_mesa}`}`}
                            title="Imprimir comanda" onClick={() => imprimirComandas([p], negocio.nombre, comandera)}>
                            <Printer aria-hidden size={18} />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                  {lista.length === 0 && <li className="px-1 py-4 text-center text-sm text-suave">—</li>}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {verTiempos && <TiemposYEstaciones onCerrar={() => setVerTiempos(false)} />}
      {verComandera && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-tinta/40 p-4" onClick={() => setVerComandera(false)}>
          <div role="dialog" aria-modal aria-labelledby="titulo-comandera" onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] w-full max-w-md animate-entrar overflow-y-auto rounded-[32px] bg-crema p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 id="titulo-comandera" className="font-titulo text-2xl">Comandera</h2>
              <button aria-label="Cerrar" className="grid h-10 w-10 place-items-center rounded-full border border-borde bg-papel" onClick={() => setVerComandera(false)}>
                <X aria-hidden size={18} />
              </button>
            </div>
            <p className="mb-4 text-sm text-suave">Estos ajustes valen para esta computadora.</p>
            <AjustesComandera local={negocio.nombre} sector={sector} />
          </div>
        </div>
      )}
    </div>
  );
}
