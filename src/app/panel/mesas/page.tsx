"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { ETIQUETA_ESTADO, hora, mensajeError, minutosDesde, precio, textoOpciones } from "@/lib/formato";
import { usePanel } from "@/components/PanelContexto";
import type { MedioPago, Mesa, Pedido, Sector } from "@/lib/tipos";
import { EditorPlano, PestanasSector, PlanoVista, Referencias, enPlano, etiquetaMesa } from "@/components/PlanoSalon";
import { Map as IconoPlano } from "lucide-react";
import { estiloMarca } from "@/lib/color";
import { useMesasReservadas } from "@/lib/useMesasReservadas";
import { BotonFacturar } from "@/components/Facturar";
import { NOMBRE_PLAN } from "@/lib/suscripcion";

const LISTA = "lista";

const ESTILO_MESA = {
  libre: "border-borde bg-papel text-suave",
  ocupada: "border-frutilla bg-frutilla/15",
  pide_cuenta: "border-tinta bg-tinta/10",
} as const;

export default function Mesas() {
  const { negocio, suscripcion } = usePanel();
  // El plan de entrada (Mesa) es solo mostrador: sin mesas ni pedido desde la mesa.
  if ((suscripcion?.plan_vigente ?? negocio.plan) !== "inicial") return <MesasDelSalon />;
  return (
    <section className="tarjeta mx-auto max-w-2xl p-6" style={estiloMarca(negocio.color)}>
      <p className="text-4xl" aria-hidden>🔒</p>
      <h1 className="mt-2 font-titulo text-3xl">Mesas y salón</h1>
      <p className="mt-1 text-suave">Disponible desde el plan {NOMBRE_PLAN.basico}. Tu plan {NOMBRE_PLAN.inicial} es para vender por mostrador.</p>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2">
        {SALON_INCLUYE.map(([t, d]) => (
          <li key={t} className="rounded-2xl bg-crema/80 p-3"><p className="font-extrabold">{t}</p><p className="text-sm text-suave">{d}</p></li>
        ))}
      </ul>
      <Link href="/panel/suscripcion" className="btn-primario mt-5 inline-block">Pasarme a {NOMBRE_PLAN.basico}</Link>
    </section>
  );
}

const SALON_INCLUYE = [
  ["Plano del salón", "Tus mesas por sector, como están en el local."],
  ["Pedido desde la mesa", "El cliente escanea el QR y pide sin esperar al mozo."],
  ["Llamado al mozo", "Aviso en la barra cuando una mesa llama o pide la cuenta."],
  ["Cuenta por mesa", "Ves qué pidió cada mesa y la cobrás al cerrar."],
];

function MesasDelSalon() {
  const { negocio, usuario, suscripcion } = usePanel();
  // Reservas (Premium): la mesa asignada se marca "Reservada" desde 30 minutos antes. No cambia su estado.
  const reservadas = useMesasReservadas((suscripcion?.plan_vigente ?? negocio.plan) === "premium");
  const [mesas, setMesas] = useState<Mesa[]>([]);
  const [sectores, setSectores] = useState<Sector[]>([]);
  const [editando, setEditando] = useState(false);
  const [pestana, setPestana] = useState<string | null>(null);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [elegida, setElegida] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const sb = supabase();
    const [m, c, s] = await Promise.all([
      sb.from("mesas").select("*").eq("activa", true).order("numero"),
      sb.from("cuentas").select("id").is("cerrada_at", null),
      sb.from("sectores").select("*").order("orden").order("creado_at"),
    ]);
    setMesas(m.data ?? []);
    setSectores(s.data ?? []);
    const cuentas = (c.data ?? []).map((x) => x.id);
    if (cuentas.length === 0) return setPedidos([]);
    const p = await sb.from("pedidos").select("*, items_pedido(*)").in("cuenta_id", cuentas).order("creado_at");
    setPedidos((p.data ?? []) as Pedido[]);
  }, []);

  useEffect(() => {
    cargar();
    const sb = supabase();
    const canal = sb.channel(`mesas-${negocio.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "mesas", filter: `negocio_id=eq.${negocio.id}` }, () => cargar())
      .on("postgres_changes", { event: "*", schema: "public", table: "pedidos", filter: `negocio_id=eq.${negocio.id}` }, () => cargar())
      .subscribe();
    const respaldo = setInterval(cargar, 20000);
    return () => { sb.removeChannel(canal); clearInterval(respaldo); };
  }, [cargar, negocio.id]);

  const totalMesa = (id: string) => pedidos.filter((p) => p.mesa_id === id && p.estado !== "cancelado").reduce((s, p) => s + Number(p.total), 0);
  const mesa = mesas.find((m) => m.id === elegida) ?? null;
  const llamando = mesas.filter((m) => m.llamado_at);
  const ocupadas = mesas.filter((m) => m.estado !== "libre").length;
  const esDuenio = usuario.rol === "duenio";

  // Pestañas: un sector por cada uno que tenga mesas en el plano, y "Lista" con todas (como siempre).
  const conPlano = sectores.filter((s) => mesas.some((m) => enPlano(m) && m.sector_id === s.id));
  const pestanas = conPlano.length > 0 ? [...conPlano, { id: LISTA, nombre: "Lista" }] : [];
  const actual = pestanas.find((p) => p.id === pestana)?.id ?? pestanas[0]?.id ?? LISTA;
  const elegirPestana = (id: string) => {
    setPestana(id);
    try { localStorage.setItem(`mesas-pestana-${negocio.id}`, id); } catch {}
  };
  useEffect(() => {
    try { setPestana(localStorage.getItem(`mesas-pestana-${negocio.id}`)); } catch {}
  }, [negocio.id]);

  if (editando) {
    return (
      <div style={estiloMarca(negocio.color)}>
        <h1 className="mb-3 font-titulo text-2xl">Plano del salón</h1>
        <EditorPlano negocioId={negocio.id} mesas={mesas} sectores={sectores} onCambio={cargar} onListo={() => setEditando(false)} />
      </div>
    );
  }

  return (
    <div style={estiloMarca(negocio.color)}>
      <div className="mb-4 flex flex-wrap items-baseline gap-3">
        <h1 className="font-titulo text-2xl">Mesas</h1>
        <span className="text-sm text-suave">{ocupadas} ocupadas de {mesas.length}</span>
        {esDuenio && (
          <button className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-borde bg-papel px-4 py-2 text-sm font-bold hover:bg-crema"
            onClick={() => setEditando(true)}>
            <IconoPlano aria-hidden size={16} /> {conPlano.length > 0 ? "Editar plano" : "Armar plano del salón"}
          </button>
        )}
      </div>

      {llamando.length > 0 && (
        <div role="alert" className="mb-4 rounded-2xl bg-frutilla px-4 py-3 font-semibold text-white">
          Te llaman: {llamando.map((m) => `Mesa ${m.numero}${m.estado === "pide_cuenta" ? " (cuenta)" : ""}`).join(" · ")}
        </div>
      )}

      {pestanas.length > 0 && (
        <PestanasSector sectores={pestanas} activo={actual} onElegir={elegirPestana}
          contar={(id) => mesas.filter((m) => (id === LISTA ? false : m.sector_id === id && enPlano(m)) && m.estado !== "libre").length} />
      )}

      {actual !== LISTA && (
        <>
          <PlanoVista mesas={mesas.filter((m) => enPlano(m) && m.sector_id === actual)} elegida={elegida} onElegir={setElegida} total={totalMesa}
            reservada={(id) => reservadas.get(id)?.hora} />
          <Referencias conReservas={reservadas.size > 0} />
        </>
      )}

      {actual === LISTA && <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {mesas.map((m) => (
          <button key={m.id} onClick={() => setElegida(m.id)}
            className={`relative aspect-square rounded-2xl border-2 p-3 text-left transition active:scale-95 ${ESTILO_MESA[m.estado]} ${elegida === m.id ? "ring-4 ring-choco/30" : ""}`}>
            <span className="font-titulo text-3xl text-tinta">{m.numero}</span>
            {m.nombre && <span className="block truncate text-xs text-suave">{m.nombre}</span>}
            <span className="absolute bottom-3 left-3 right-3 text-sm font-semibold">
              {m.estado === "libre" ? "Libre" : precio(totalMesa(m.id))}
              {m.estado === "pide_cuenta" && <span className="block text-xs font-bold text-tinta">Pide la cuenta</span>}
            </span>
            {reservadas.has(m.id) && (
              <span className="mt-1 block w-fit rounded-full border border-frutilla bg-papel px-2 text-[11px] font-extrabold text-frutilla-osc">
                Reservada {reservadas.get(m.id)!.hora}
              </span>
            )}
            {m.llamado_at && <span className="absolute right-2 top-2 h-3 w-3 animate-ping rounded-full bg-frutilla" aria-label="Llamando" />}
          </button>
        ))}
      </div>}
      {mesas.length === 0 && <p className="tarjeta p-6 text-center text-suave">No hay mesas. El dueño las crea en “Local y QR”.</p>}

      {mesa && (
        <DetalleMesa mesa={mesa} reserva={reservadas.get(mesa.id)} pedidos={pedidos.filter((p) => p.mesa_id === mesa.id)} total={totalMesa(mesa.id)}
          onCerrar={() => setElegida(null)} onCambio={cargar} />
      )}
    </div>
  );
}

function DetalleMesa({ mesa, reserva, pedidos, total, onCerrar, onCambio }: {
  mesa: Mesa; reserva?: { hora: string; nombre: string; personas: number }; pedidos: Pedido[]; total: number; onCerrar: () => void; onCambio: () => void;
}) {
  const [cobrando, setCobrando] = useState(false);
  const [error, setError] = useState("");
  // Mesa recién cobrada: se puede facturar antes de cerrar el panel.
  const [cobrada, setCobrada] = useState<{ cuenta: string; total: number } | null>(null);

  async function atendido() {
    await supabase().from("mesas").update({ llamado_at: null }).eq("id", mesa.id);
    onCambio();
  }

  // Las mesas se cobran en el momento: el fiado se sacó porque hoy los locales no fían.
  async function cobrar(medio: MedioPago) {
    setError("");
    const { error } = await supabase().rpc("cerrar_mesa", {
      p_mesa: mesa.id, p_medio: medio, p_deudor: null, p_nuevo_deudor: null,
    });
    if (error) return setError(mensajeError(error));
    setCobrando(false);
    onCambio();
    const cuenta = pedidos.find((p) => p.cuenta_id)?.cuenta_id;
    if (cuenta && total > 0) setCobrada({ cuenta, total });
    else onCerrar();
  }

  if (cobrada) {
    return (
      <div className="fixed inset-0 z-30 grid place-items-center bg-tinta/40 p-4" onClick={onCerrar}>
        <div role="dialog" aria-modal aria-label="Mesa cobrada" onClick={(e) => e.stopPropagation()}
          className="w-full max-w-sm animate-entrar rounded-[32px] bg-crema p-6 text-center">
          <p className="text-sm font-semibold uppercase text-suave">{etiquetaMesa(mesa)} cobrada</p>
          <p className="mt-1 font-titulo text-4xl">{precio(cobrada.total)}</p>
          <BotonFacturar cuenta={cobrada.cuenta} className="btn-secundario mt-5 w-full py-2.5 text-sm" />
          <button className="btn-primario mt-3 w-full" autoFocus onClick={onCerrar}>Listo</button>
        </div>
      </div>
    );
  }

  async function cancelar(p: Pedido) {
    if (!confirm(`¿Cancelar el pedido de las ${hora(p.creado_at)}? No se cobra.`)) return;
    await supabase().from("pedidos").update({ estado: "cancelado" }).eq("id", p.id);
    onCambio();
  }

  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-tinta/30" onClick={onCerrar}>
      <aside role="dialog" aria-label={etiquetaMesa(mesa)} onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col overflow-y-auto bg-crema p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-titulo text-3xl">Mesa {mesa.numero}{mesa.nombre && <span className="ml-2 text-lg text-suave">{mesa.nombre}</span>}</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="h-10 w-10 rounded-full border border-borde bg-papel">✕</button>
        </div>

        {reserva && (
          <p className="mt-4 rounded-2xl border border-frutilla bg-papel p-3 text-sm">
            <b className="text-frutilla-osc">Reservada {reserva.hora}</b> · {reserva.nombre} · {reserva.personas} {reserva.personas === 1 ? "persona" : "personas"}
          </p>
        )}
        {mesa.llamado_at && (
          <button className="btn-primario mt-4 w-full" onClick={atendido}>
            Ya atendí el llamado ({minutosDesde(mesa.llamado_at)} min)
          </button>
        )}

        <div className="mt-4 flex-1 space-y-3">
          {pedidos.length === 0 && <p className="tarjeta p-5 text-center text-suave">Mesa sin pedidos.</p>}
          {pedidos.map((p) => (
            <article key={p.id} className={`tarjeta p-4 ${p.estado === "cancelado" ? "opacity-50" : ""}`}>
              <div className="flex items-center justify-between text-sm">
                <span className="text-suave">{hora(p.creado_at)}{p.origen === "mozo" ? " · mozo" : " · QR"}</span>
                <span className="font-semibold">{ETIQUETA_ESTADO[p.estado]}</span>
              </div>
              <ul className="mt-2 space-y-1">
                {p.items_pedido?.map((it) => (
                  <li key={it.id} className="flex justify-between gap-3">
                    <span>{it.cantidad} × {it.nombre_producto}{it.opciones.length > 0 && <span className="text-sm text-suave"> ({textoOpciones(it.opciones)})</span>}</span>
                    <span className="shrink-0">{precio(it.cantidad * it.precio_unitario)}</span>
                  </li>
                ))}
              </ul>
              {p.estado !== "cancelado" && p.estado !== "entregado" && (
                <button className="mt-2 text-sm text-frutilla-osc underline" onClick={() => cancelar(p)}>Cancelar pedido</button>
              )}
            </article>
          ))}
        </div>

        <div className="sticky bottom-0 -mx-5 mt-4 border-t border-borde bg-crema px-5 pt-4">
          <div className="flex justify-between font-titulo text-2xl"><span>Total</span><span>{precio(total)}</span></div>
          {error && <p role="alert" className="mt-2 text-sm text-frutilla-osc">{error}</p>}
          {cobrando ? (
            <div className="mt-3 grid grid-cols-3 gap-2">
              {(["efectivo", "qr", "tarjeta"] as const).map((m) => (
                <button key={m} className="btn-primario px-2 capitalize" onClick={() => cobrar(m)}>{m === "qr" ? "QR / MP" : m}</button>
              ))}
              <button className="col-span-3 text-sm text-suave underline" onClick={() => setCobrando(false)}>Volver</button>
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link href={`/m/${mesa.codigo}?mozo=1`} className="btn-secundario">Cargar pedido</Link>
              <button className="btn-primario" disabled={mesa.estado === "libre"} onClick={() => setCobrando(true)}>
                Cobrar y cerrar
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
