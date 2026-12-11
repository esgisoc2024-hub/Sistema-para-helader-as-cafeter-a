"use client";
// Panel privado de la plataforma: todos los locales, su actividad y su estado. Solo cuentas administradoras.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { mensajeError, precio } from "@/lib/formato";
import { infoRubro } from "@/lib/rubros";
import { CorreosAdmin } from "@/components/CorreosAdmin";
import { CobrosAdmin } from "@/components/CobrosAdmin";
import { RecomendacionesAdmin } from "@/components/RecomendacionesAdmin";
import {
  Activity, AlarmClock, Ban, Building2, CircleOff, CreditCard, Gift, LayoutGrid, LogOut, Mail, Settings, Wallet, type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { NOMBRE_PLAN, PLANES_ORDEN, type Plan } from "@/lib/suscripcion";

type Estado = "prueba" | "activo" | "suspendido";
interface Local {
  id: string; nombre: string; estado: Estado; plan: Plan; plan_solicitado: Plan | null; telefono: string | null; rubro: string | null; alta: string; logo_url: string | null;
  duenio: string | null; email: string | null; equipo: number; mesas: number; productos: number;
  pedidos_7d: number; pedidos_30d: number; ventas_30d: number; ultimo_pedido: string | null;
  contacto: string | null; pagado_hasta: string | null; notas: string | null;
  situacion: "prueba" | "gracia" | "vencida" | "activo" | "suspendido"; prueba_hasta: string | null;
  mp_estado: string | null; mp_plan: Plan | null;
}
interface Config { dias_prueba: number; dias_gracia: number; precio_inicial: number; precio_basico: number; precio_premium: number; email_avisos: string }

const ESTADOS: Record<Estado, { texto: string; clase: string }> = {
  prueba: { texto: "En prueba", clase: "bg-limon/25 text-tinta" },
  activo: { texto: "Activo", clase: "bg-menta text-white" },
  suspendido: { texto: "Suspendido", clase: "bg-frutilla text-white" },
};
const FILTROS = { todos: "Todos", uso: "Lo usan", sinuso: "Sin uso", prueba: "Prueba por vencer", vencidos: "Pago vencido", suspendidos: "Suspendidos" } as const;
const ICONO_FILTRO: Record<keyof typeof FILTROS, LucideIcon> = {
  todos: LayoutGrid, uso: Activity, sinuso: CircleOff, prueba: AlarmClock, vencidos: CreditCard, suspendidos: Ban,
};
type Vista = "locales" | "ajustes" | "cobros" | "recomendaciones" | "correos";
type Filtro = keyof typeof FILTROS;

const dias = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
const fecha = (iso: string) => new Date(iso).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" });
const hoy = () => new Date().toISOString().slice(0, 10);
const usa = (l: Local) => l.pedidos_7d > 0;
// Solo cuenta como vencido un local activo con fecha de pago ya pasada (sin fecha cargada no se marca).
const vencido = (l: Local) => l.estado === "activo" && !!l.pagado_hasta && l.pagado_hasta < hoy();
const diasPrueba = (l: Local) => l.prueba_hasta ? Math.round((new Date(l.prueba_hasta + "T12:00:00").getTime() - new Date(hoy() + "T12:00:00").getTime()) / 86400000) : null;
// Prueba que termina en 3 días o menos, o que ya terminó (en gracia o vencida).
const pruebaPorVencer = (l: Local) => l.estado === "prueba" && (l.situacion !== "prueba" || (diasPrueba(l) ?? 99) <= 3);
const MP: Record<string, string> = { authorized: "Mercado Pago al día", pending: "Mercado Pago: esperando el pago", paused: "Mercado Pago: pausada", cancelled: "Mercado Pago: cancelada" };

function textoPrueba(l: Local) {
  if (l.estado !== "prueba") return null;
  const d = diasPrueba(l);
  if (l.situacion === "vencida") return "Prueba vencida: carta QR pausada";
  if (l.situacion === "gracia") return "Prueba terminada: en días de gracia";
  if (d === null) return "En prueba";
  return d === 0 ? "Prueba: termina hoy" : `Prueba: quedan ${d} ${d === 1 ? "día" : "días"} (hasta ${fecha(l.prueba_hasta + "T12:00:00")})`;
}

function ultimaActividad(l: Local) {
  if (!l.ultimo_pedido) return "Nunca hizo un pedido";
  const d = dias(l.ultimo_pedido);
  return d === 0 ? "Último pedido: hoy" : d === 1 ? "Último pedido: ayer" : `Último pedido: hace ${d} días`;
}

export default function Admin() {
  const [acceso, setAcceso] = useState<"cargando" | "si" | "no">("cargando");
  const [locales, setLocales] = useState<Local[]>([]);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [busqueda, setBusqueda] = useState("");
  const [editando, setEditando] = useState<Local | null>(null);
  const [vista, setVista] = useState<Vista>("locales");
  const router = useRouter();

  const cargar = useCallback(async () => {
    const { data, error } = await supabase().rpc("admin_locales");
    if (error) return setAcceso("no");
    setLocales((data ?? []) as Local[]);
    setAcceso("si");
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  if (acceso === "cargando") return <main className="grid min-h-dvh place-items-center text-suave">Cargando…</main>;
  if (acceso === "no") {
    return (
      <main className="grid min-h-dvh place-items-center p-8 text-center">
        <div>
          <p className="font-titulo text-2xl">Esta sección es privada</p>
          <Link href="/panel" className="mt-3 inline-block text-frutilla underline">Volver a mi panel</Link>
        </div>
      </main>
    );
  }

  const cuenta = {
    todos: locales.length, uso: locales.filter(usa).length,
    sinuso: locales.filter((l) => !usa(l) && l.estado !== "suspendido").length, prueba: locales.filter(pruebaPorVencer).length,
    vencidos: locales.filter(vencido).length, suspendidos: locales.filter((l) => l.estado === "suspendido").length,
  };
  const b = busqueda.trim().toLowerCase();
  const visibles = locales.filter((l) =>
    (filtro === "todos" || (filtro === "uso" && usa(l)) || (filtro === "sinuso" && !usa(l) && l.estado !== "suspendido")
      || (filtro === "prueba" && pruebaPorVencer(l)) || (filtro === "vencidos" && vencido(l)) || (filtro === "suspendidos" && l.estado === "suspendido"))
    && (!b || `${l.nombre} ${l.duenio ?? ""} ${l.email ?? ""}`.toLowerCase().includes(b)));

  const opcion = (activo: boolean, Icono: LucideIcon, texto: string, accion: () => void, extra?: React.ReactNode) => (
    <li>
      <button type="button" onClick={accion} aria-current={activo ? "page" : undefined}
        className={`flex w-full items-center gap-3 rounded-lg px-3 py-1.5 text-left text-sm font-bold transition ${
          activo ? "bg-rubor text-frutilla-osc" : "text-suave hover:bg-crema hover:text-tinta"}`}>
        <Icono aria-hidden size={18} className="shrink-0" />
        <span className="flex-1">{texto}</span>{extra}
      </button>
    </li>
  );

  return (
    <main className="tema-saas min-h-dvh md:grid md:grid-cols-[250px_1fr]">
      {/* Menú de la administración de Mesa Match */}
      <aside className="border-b border-borde bg-papel md:sticky md:top-0 md:h-dvh md:border-b-0 md:border-r">
        <nav aria-label="Administración de Mesa Match" className="flex h-full flex-col">
          <div className="flex items-center gap-3 border-b border-borde px-4 py-4">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-choco font-titulo text-lg text-white">M</span>
            <div className="min-w-0">
              <p className="font-titulo text-base leading-tight">Mesa Match</p>
              <p className="text-xs text-suave">Administración · solo vos</p>
            </div>
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto px-3 py-3">
            <div>
              <p className="px-3 pb-1 text-xs font-bold text-suave">Locales</p>
              <ul className="space-y-0.5">
                {(Object.keys(FILTROS) as Filtro[]).map((f) => opcion(vista === "locales" && filtro === f, ICONO_FILTRO[f], FILTROS[f],
                  () => { setVista("locales"); setFiltro(f); },
                  <span className="text-xs tabular-nums opacity-70">{cuenta[f]}</span>))}
              </ul>
            </div>
            <div>
              <p className="px-3 pb-1 text-xs font-bold text-suave">Plataforma</p>
              <ul className="space-y-0.5">
                {opcion(vista === "ajustes", Settings, "Prueba, precios y avisos", () => setVista("ajustes"))}
                {opcion(vista === "cobros", Wallet, "Cobros", () => setVista("cobros"))}
                {opcion(vista === "recomendaciones", Gift, "Recomendaciones", () => setVista("recomendaciones"))}
                {opcion(vista === "correos", Mail, "Correos", () => setVista("correos"))}
              </ul>
            </div>
          </div>
          <div className="space-y-1 border-t border-borde px-3 py-3">
            <Link href="/panel" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-bold text-suave hover:bg-crema hover:text-tinta">
              <Building2 aria-hidden size={18} /> Ir al panel de mi local
            </Link>
            <button onClick={async () => { await supabase().auth.signOut(); router.replace("/login"); }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-bold text-suave hover:bg-crema hover:text-tinta">
              <LogOut aria-hidden size={18} /> Salir
            </button>
          </div>
        </nav>
      </aside>

      <div className="min-w-0 px-4 py-6 md:px-8">
      {vista === "ajustes" && (
        <div className="max-w-3xl">
          <h1 className="font-titulo text-3xl">Prueba, precios y avisos</h1>
          <AjustesPrueba siempreAbierto />
        </div>
      )}
      {vista === "cobros" && <CobrosAdmin />}
      {vista === "recomendaciones" && <RecomendacionesAdmin />}
      {vista === "correos" && <CorreosAdmin />}
      {vista === "locales" && (<>
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="font-titulo text-3xl">{filtro === "todos" ? "Mis locales" : FILTROS[filtro]}</h1>
        <span className="text-sm text-suave">{visibles.length} {visibles.length === 1 ? "local" : "locales"}</span>
      </div>
      <input className="campo mt-4" placeholder="Buscar por local, dueño o email" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />

      <ul className="mt-4 grid gap-3 md:grid-cols-2">
        {visibles.map((l) => (
          <li key={l.id}>
            <button onClick={() => setEditando(l)} className="tarjeta w-full p-4 text-left transition active:scale-[0.98]">
              <div className="flex items-start gap-3">
                {l.logo_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={l.logo_url} alt="" className="h-11 w-11 shrink-0 rounded-xl bg-papel object-contain" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-lg font-extrabold">{l.nombre}</p>
                  <p className="truncate text-sm text-suave">{l.duenio ?? "Sin dueño"}{l.email && ` · ${l.email}`}</p>
                  <p className="truncate text-sm text-suave">{infoRubro(l.rubro).emoji} {infoRubro(l.rubro).nombre}</p>
                  {l.telefono && <p className="truncate text-sm text-suave">WhatsApp: {l.telefono}</p>}
                  {l.plan_solicitado && l.plan_solicitado !== l.plan && (
                    <p className="mt-1 inline-block rounded-full bg-limon/30 px-2 py-0.5 text-xs font-extrabold">Pidió {NOMBRE_PLAN[l.plan_solicitado]} al registrarse</p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${ESTADOS[l.estado].clase}`}>{ESTADOS[l.estado].texto}</span>
                  <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${l.plan === "premium" ? "bg-choco text-white" : "bg-papel text-suave"}`}>
                    {NOMBRE_PLAN[l.plan]}
                  </span>
                </div>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                <Dato valor={String(l.pedidos_7d)} titulo="pedidos, 7 días" alerta={!usa(l)} />
                <Dato valor={String(l.pedidos_30d)} titulo="pedidos, 30 días" />
                <Dato valor={precio(l.ventas_30d)} titulo="cobrado, 30 días" />
              </dl>
              <p className={`mt-3 text-sm ${usa(l) ? "text-suave" : "font-bold text-frutilla-osc"}`}>{ultimaActividad(l)}</p>
              <p className="text-sm text-suave">
                Alta: {fecha(l.alta)} · {l.mesas} mesas · {l.productos} productos · {l.equipo} en el equipo
              </p>
              <p className={`text-sm ${vencido(l) ? "font-bold text-frutilla-osc" : "text-suave"}`}>
                {l.pagado_hasta ? `Pagado hasta: ${fecha(l.pagado_hasta + "T12:00:00")}` : "Sin pagos anotados"}
              </p>
              {textoPrueba(l) && <p className={`text-sm ${pruebaPorVencer(l) ? "font-bold text-frutilla-osc" : "text-suave"}`}>{textoPrueba(l)}</p>}
              {l.mp_estado && <p className={`text-sm ${l.mp_estado === "authorized" ? "text-suave" : "font-bold text-frutilla-osc"}`}>
                {MP[l.mp_estado] ?? `Mercado Pago: ${l.mp_estado}`}{l.mp_plan && ` · plan ${NOMBRE_PLAN[l.mp_plan]}`}
              </p>}
              {l.notas && <p className="mt-2 rounded-xl bg-rubor/60 px-3 py-2 text-sm">{l.notas}</p>}
            </button>
          </li>
        ))}
      </ul>
      {visibles.length === 0 && <p className="tarjeta mt-4 p-6 text-center text-suave">No hay locales en esta vista.</p>}
      </>)}

      {editando && <Editar local={editando} onCerrar={() => setEditando(null)} onGuardado={() => { setEditando(null); cargar(); }} />}
      </div>
    </main>
  );
}

function Dato({ valor, titulo, alerta }: { valor: string; titulo: string; alerta?: boolean }) {
  return (
    <div className="rounded-xl bg-crema/80 px-1 py-2">
      <dd className={`font-titulo text-xl ${alerta ? "text-frutilla-osc" : ""}`}>{valor}</dd>
      <dt className="text-xs text-suave">{titulo}</dt>
    </div>
  );
}

function Editar({ local, onCerrar, onGuardado }: { local: Local; onCerrar: () => void; onGuardado: () => void }) {
  const [estado, setEstado] = useState<Estado>(local.estado);
  const [plan, setPlan] = useState(local.plan);
  const [contacto, setContacto] = useState(local.contacto ?? "");
  const [pagado, setPagado] = useState(local.pagado_hasta ?? "");
  const [notas, setNotas] = useState(local.notas ?? "");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function extender(dias: number) {
    setGuardando(true); setError("");
    const { error } = await supabase().rpc("admin_extender_prueba", { p_negocio: local.id, p_dias: dias });
    setGuardando(false);
    if (error) return setError(mensajeError(error));
    onGuardado();
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (estado === "suspendido" && local.estado !== "suspendido"
      && !confirm(`¿Suspender ${local.nombre}? Sus clientes no van a poder pedir desde el QR hasta que lo reactives.`)) return;
    setGuardando(true); setError("");
    const { error } = await supabase().rpc("admin_actualizar_local", {
      p_negocio: local.id, p_estado: estado, p_contacto: contacto, p_pagado_hasta: pagado || null, p_notas: notas, p_plan: plan,
    });
    setGuardando(false);
    if (error) return setError(mensajeError(error));
    onGuardado();
  }

  return (
    <div className="fixed inset-0 z-30 grid place-items-center bg-tinta/40 p-4" onClick={onCerrar}>
      <form onSubmit={guardar} onClick={(e) => e.stopPropagation()} className="max-h-[90dvh] w-full max-w-md animate-entrar overflow-y-auto rounded-[28px] bg-crema p-5">
        <h2 className="font-titulo text-2xl">{local.nombre}</h2>
        <p className="text-sm text-suave">{local.duenio}{local.email && ` · ${local.email}`}</p>

        <fieldset className="mt-4">
          <legend className="etiqueta">Estado</legend>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(ESTADOS) as Estado[]).map((e) => (
              <button key={e} type="button" onClick={() => setEstado(e)} aria-pressed={estado === e}
                className={`rounded-2xl border-2 px-2 py-3 text-sm font-extrabold ${estado === e ? `border-transparent ${ESTADOS[e].clase}` : "border-borde bg-papel"}`}>
                {ESTADOS[e].texto}
              </button>
            ))}
          </div>
          {estado === "suspendido" && <p className="mt-2 text-sm text-frutilla-osc">Con el local suspendido, la carta del QR muestra “no disponible” y no entran pedidos.</p>}
        </fieldset>

        <fieldset className="mt-4">
          <legend className="etiqueta">Plan</legend>
          <div className="grid grid-cols-3 gap-2">
            {PLANES_ORDEN.map((p) => (
              <button key={p} type="button" onClick={() => setPlan(p)} aria-pressed={plan === p}
                className={`rounded-2xl border-2 px-2 py-3 text-sm font-extrabold ${plan === p ? "border-transparent bg-choco text-white" : "border-borde bg-papel"}`}>
                {NOMBRE_PLAN[p]}
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm text-suave">Mesa no tiene mesas ni pedido desde el QR. Mesa Match PRO suma Administración (caja, libro diario y más), reservas y Club.</p>
        </fieldset>

        {local.estado !== "activo" && (
          <fieldset className="mt-4">
            <legend className="etiqueta">Prueba gratis</legend>
            <p className="text-sm text-suave">{textoPrueba(local) ?? "Sin prueba"}</p>
            <div className="mt-2 flex gap-2">
              {[7, 14].map((d) => (
                <button key={d} type="button" className="btn-secundario" disabled={guardando} onClick={() => extender(d)}>+{d} días de prueba</button>
              ))}
            </div>
          </fieldset>
        )}

        <label className="etiqueta mt-4" htmlFor="a-pagado">Pagado hasta</label>
        <input id="a-pagado" type="date" className="campo" value={pagado} onChange={(e) => setPagado(e.target.value)} />
        <label className="etiqueta mt-3" htmlFor="a-contacto">WhatsApp o teléfono</label>
        <input id="a-contacto" className="campo" value={contacto} onChange={(e) => setContacto(e.target.value)} />
        <label className="etiqueta mt-3" htmlFor="a-notas">Notas (solo las ves vos)</label>
        <textarea id="a-notas" rows={4} className="campo" value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Ej: pidió dividir la cuenta. Volver a llamar el lunes." />

        {error && <p role="alert" className="mt-3 text-sm text-frutilla-osc">{error}</p>}
        <div className="mt-5 flex gap-2">
          <button type="button" className="btn-secundario ml-auto" onClick={onCerrar}>Cancelar</button>
          <button className="btn-primario" disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</button>
        </div>
      </form>
    </div>
  );
}

// Ajustes de la prueba gratis y los planes: valen para los locales que se registren desde ahora.
function AjustesPrueba({ siempreAbierto = false }: { siempreAbierto?: boolean }) {
  const [abierto, setAbierto] = useState(siempreAbierto);
  const [c, setC] = useState<Config | null>(null);
  const [mensaje, setMensaje] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (abierto && !c) supabase().rpc("admin_config").then(({ data }) => data && setC(data as Config));
  }, [abierto, c]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!c) return;
    setGuardando(true); setMensaje("");
    const { error } = await supabase().rpc("admin_guardar_config", {
      p_dias_prueba: Number(c.dias_prueba), p_dias_gracia: Number(c.dias_gracia),
      p_precio_basico: Number(c.precio_basico), p_precio_premium: Number(c.precio_premium), p_email_avisos: c.email_avisos, p_precio_inicial: Number(c.precio_inicial),
    });
    setGuardando(false);
    setMensaje(error ? mensajeError(error) : "Guardado.");
  }

  const campo = (k: keyof Config, titulo: string, tipo = "number") => (
    <label className="block">
      <span className="etiqueta">{titulo}</span>
      <input type={tipo} className="campo" value={c ? String(c[k]) : ""} min={tipo === "number" ? 0 : undefined}
        onChange={(e) => c && setC({ ...c, [k]: tipo === "number" ? Number(e.target.value) : e.target.value })} required />
    </label>
  );

  return (
    <details className="tarjeta mt-3 p-4" open={abierto} onToggle={(e) => setAbierto((e.target as HTMLDetailsElement).open)}>
      <summary className="cursor-pointer font-extrabold">Prueba gratis, precios y avisos</summary>
      {!c ? <p className="mt-3 text-sm text-suave">Cargando…</p> : (
        <form onSubmit={guardar} className="mt-3 grid gap-3 sm:grid-cols-2">
          {campo("dias_prueba", "Días de prueba gratis")}
          {campo("dias_gracia", "Días de gracia al vencer")}
          {campo("precio_inicial", `Precio ${NOMBRE_PLAN.inicial} por mes ($)`)}
          {campo("precio_basico", `Precio ${NOMBRE_PLAN.basico} por mes ($)`)}
          {campo("precio_premium", `Precio ${NOMBRE_PLAN.premium} por mes ($)`)}
          <div className="sm:col-span-2">{campo("email_avisos", "Email donde recibís los avisos", "email")}</div>
          <p className="text-sm text-suave sm:col-span-2">
            Los días de prueba valen para los locales que se registren desde ahora; a uno en particular le podés extender la prueba desde su ficha.
            Los precios nuevos valen para las suscripciones nuevas (las de Mercado Pago ya creadas siguen con su precio).
          </p>
          <div className="flex items-center gap-3 sm:col-span-2">
            <button className="btn-primario" disabled={guardando}>{guardando ? "Guardando…" : "Guardar ajustes"}</button>
            {mensaje && <span className="text-sm text-suave">{mensaje}</span>}
          </div>
        </form>
      )}
    </details>
  );
}
