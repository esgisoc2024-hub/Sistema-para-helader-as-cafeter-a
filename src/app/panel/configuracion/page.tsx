"use client";
// Configuración del local. Integraciones: cada local carga las credenciales que le dio cada app (delivery y cobros).
import { useCallback, useEffect, useState } from "react";
import { CircleCheck, Printer } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { usePanel } from "@/components/PanelContexto";
import { infoRubro } from "@/lib/rubros";
import { AjustesComandera, useAjustesComandera } from "@/components/AjustesComandera";

type App = "rappi" | "pedidosya" | "mercadopago" | "nave";
interface Guardada { app: App; client_id: string; tienda_id: string; actualizado_at: string }

interface InfoApp {
  app: App; nombre: string; inicial: string; color: string; para: string;
  id: string; secreto: string; tienda: string | null; ayuda: string;
}

const DELIVERY: InfoApp[] = [
  {
    app: "rappi", nombre: "Rappi", inicial: "R", color: "#FF441F", para: "Recibí los pedidos de Rappi en Mesa Match, sin tablet aparte.",
    id: "Client ID", secreto: "Client Secret", tienda: "ID de tienda (Store ID)",
    ayuda: "Pedíselas a tu ejecutivo de cuenta de Rappi o en el portal de aliados.",
  },
  {
    app: "pedidosya", nombre: "PedidosYa", inicial: "P", color: "#EA004B", para: "Recibí los pedidos de PedidosYa en Mesa Match, sin tablet aparte.",
    id: "Client ID", secreto: "Client Secret", tienda: "ID del local (Vendor ID)",
    ayuda: "Pedíselas a tu ejecutivo de cuenta de PedidosYa o en el Portal de Partners.",
  },
];
const COBROS: InfoApp[] = [
  {
    app: "mercadopago", nombre: "Mercado Pago", inicial: "MP", color: "#009EE3", para: "Cobrá las mesas con Mercado Pago y que el pago quede registrado solo.",
    id: "Public Key", secreto: "Access Token", tienda: null,
    ayuda: "Están en mercadopago.com.ar/developers › Tus integraciones › Credenciales de producción.",
  },
  {
    app: "nave", nombre: "Nave", inicial: "N", color: "#5B2EFF", para: "Cobrá con Nave (Banco Galicia) y que el pago quede registrado solo.",
    id: "Client ID", secreto: "Client Secret", tienda: "CUIT del comercio",
    ayuda: "Pedíselas a Nave desde tu panel de Nave o a tu ejecutivo de Banco Galicia.",
  },
];

const ERRORES: Record<string, string> = {
  faltan_datos: "Completá todos los datos.",
  falta_secreto: "Falta la clave secreta.",
  sin_permiso: "Solo el dueño puede cambiar esto.",
};

export default function PaginaConfiguracion() {
  const { usuario, negocio } = usePanel();
  const [guardadas, setGuardadas] = useState<Guardada[] | null>(null);
  const cargar = useCallback(() => {
    supabase().rpc("mis_integraciones").then(({ data }) => setGuardadas((data as Guardada[]) ?? []));
  }, []);
  useEffect(() => { if (usuario.rol === "duenio") cargar(); }, [usuario.rol, cargar]);

  if (usuario.rol !== "duenio") {
    return <p className="tarjeta p-6 text-center text-suave">Esta sección es solo para el dueño del local.</p>;
  }
  const sector = infoRubro(negocio.rubro).sector;

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-titulo text-3xl">Configuración</h1>

      <section className="mt-6" aria-labelledby="integraciones">
        <h2 id="integraciones" className="font-titulo text-xl">Integraciones</h2>
        <p className="mt-1 text-sm text-suave">
          Cada app te da sus credenciales cuando das de alta la integración; copialas acá.
        </p>

        {([["Delivery", `Pedidos de las apps de delivery directo a tu ${sector}, junto con los de las mesas.`, DELIVERY],
           ["Cobros", "Cobrá con tu propia cuenta: la plata va directo a vos.", COBROS]] as const).map(([titulo, texto, apps]) => (
          <div key={titulo} className="mt-5">
            <h3 className="font-extrabold">{titulo}</h3>
            <p className="text-sm text-suave">{texto}</p>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              {apps.map((a) => (
                <TarjetaApp key={a.app} info={a} guardada={guardadas?.find((g) => g.app === a.app) ?? null}
                  cargando={guardadas === null} onCambio={cargar} />
              ))}
            </div>
          </div>
        ))}

        <p className="mt-4 text-sm text-suave">
          La clave secreta se guarda de forma privada: nadie la puede volver a ver, ni siquiera vos. Si la cambiás en la app, cargala de nuevo acá.
        </p>

        <div className="mt-6">
          <h3 className="font-extrabold">Impresión</h3>
          <p className="text-sm text-suave">Cada pedido sale impreso en la {sector.toLowerCase()} para pasarlo a preparar.</p>
          <TarjetaComandera local={negocio.nombre} sector={sector} />
        </div>
      </section>
    </div>
  );
}

function TarjetaApp({ info, guardada, cargando, onCambio }: {
  info: InfoApp; guardada: Guardada | null; cargando: boolean; onCambio: () => void;
}) {
  const [editando, setEditando] = useState(false);
  const [clientId, setClientId] = useState("");
  const [secreto, setSecreto] = useState("");
  const [tienda, setTienda] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");

  const abrir = () => {
    setClientId(guardada?.client_id ?? ""); setTienda(guardada?.tienda_id ?? ""); setSecreto(""); setError(""); setEditando(true);
  };

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true); setError("");
    const { error } = await supabase().rpc("guardar_integracion", {
      p_app: info.app, p_client_id: clientId, p_client_secret: secreto, p_tienda_id: tienda,
    });
    setEnviando(false);
    if (error) {
      const codigo = Object.keys(ERRORES).find((c) => error.message.includes(c));
      return setError(codigo ? ERRORES[codigo] : "No se pudo guardar. Probá de nuevo.");
    }
    setEditando(false); onCambio();
  }

  async function quitar() {
    setEnviando(true);
    await supabase().rpc("borrar_integracion", { p_app: info.app });
    setEnviando(false); setEditando(false); onCambio();
  }

  const id = (campo: string) => `${info.app}-${campo}`;

  return (
    <div className="tarjeta flex flex-col p-5">
      <div className="flex items-center gap-3">
        <span aria-hidden className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl font-titulo text-white ${info.inicial.length > 1 ? "text-lg" : "text-2xl"}`}
          style={{ backgroundColor: info.color }}>{info.inicial}</span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-extrabold">{info.nombre}</p>
          {cargando ? <span className="text-xs text-suave">Cargando…</span>
            : guardada
              ? <span className="inline-flex items-center gap-1 rounded-full bg-menta/20 px-2 py-0.5 text-xs font-bold text-tinta">
                  <CircleCheck aria-hidden size={13} /> Credenciales cargadas
                </span>
              : <span className="inline-block rounded-full bg-borde/60 px-2 py-0.5 text-xs font-bold text-suave">Sin conectar</span>}
        </div>
      </div>

      {editando ? (
        <form onSubmit={guardar} className="mt-4 space-y-3">
          <div>
            <label htmlFor={id("client")} className="etiqueta">{info.id}</label>
            <input id={id("client")} className="campo" autoComplete="off" value={clientId} onChange={(e) => setClientId(e.target.value)} required maxLength={200} />
          </div>
          <div>
            <label htmlFor={id("secreto")} className="etiqueta">{info.secreto}</label>
            <input id={id("secreto")} type="password" className="campo" autoComplete="new-password" value={secreto}
              onChange={(e) => setSecreto(e.target.value)} required={!guardada} maxLength={500}
              placeholder={guardada ? "Dejalo vacío para no cambiarlo" : ""} />
          </div>
          {info.tienda && (
            <div>
              <label htmlFor={id("tienda")} className="etiqueta">{info.tienda}</label>
              <input id={id("tienda")} className="campo" autoComplete="off" value={tienda} onChange={(e) => setTienda(e.target.value)} required maxLength={100} />
            </div>
          )}
          <p className="text-xs text-suave">{info.ayuda}</p>
          {error && <p role="alert" className="text-sm text-frutilla-osc">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" className="btn-primario flex-1" disabled={enviando}>{enviando ? "Guardando…" : "Guardar"}</button>
            <button type="button" className="btn-secundario" onClick={() => setEditando(false)} disabled={enviando}>Cancelar</button>
          </div>
        </form>
      ) : (
        <>
          <p className="mt-3 flex-1 text-sm text-suave">
            {guardada
              ? <>{info.id} <span className="break-all font-mono text-tinta">{guardada.client_id}</span>
                  {guardada.tienda_id && <> · {info.tienda} <span className="font-mono text-tinta">{guardada.tienda_id}</span></>}</>
              : info.para}
          </p>
          <div className="mt-4 flex gap-2">
            <button className="btn-secundario flex-1" onClick={abrir} disabled={cargando}>{guardada ? "Cambiar credenciales" : "Conectar"}</button>
            {guardada && <button className="btn-secundario px-4 text-frutilla-osc" onClick={quitar} disabled={enviando}>Quitar</button>}
          </div>
        </>
      )}
    </div>
  );
}

function TarjetaComandera({ local, sector }: { local: string; sector: string }) {
  const a = useAjustesComandera();
  return (
    <div className="tarjeta mt-3 p-5">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-tinta text-white">
          <Printer size={24} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-extrabold">Comandera de {sector.toLowerCase()}</p>
          <span className="text-sm text-suave">
            Impresora térmica de {a.ancho} mm · {a.automatica ? "imprime sola cada comanda nueva" : "se imprime con el botón de cada comanda"}
          </span>
        </div>
      </div>
      <p className="mt-3 text-sm text-suave">
        Configurala en la computadora que tiene la comandera conectada: los ajustes quedan guardados en esa computadora.
        También podés abrirlos desde la pantalla de {sector}, con el botón “Comandera”.
      </p>
      <div className="mt-4"><AjustesComandera local={local} sector={sector} /></div>
    </div>
  );
}
