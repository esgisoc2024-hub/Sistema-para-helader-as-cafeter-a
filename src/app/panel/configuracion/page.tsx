"use client";
// Configuración del local. Por ahora: Integraciones con apps de delivery (próximamente).
import { usePanel } from "@/components/PanelContexto";
import { infoRubro } from "@/lib/rubros";

const APPS = [
  { nombre: "Rappi", inicial: "R", color: "#FF441F" },
  { nombre: "PedidosYa", inicial: "P", color: "#EA004B" },
];

export default function PaginaConfiguracion() {
  const { usuario, negocio } = usePanel();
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
          Conectá las apps de delivery para que sus pedidos entren directo a tu {sector}, junto con los de las mesas.
        </p>

        <ul className="mt-4 grid gap-4 sm:grid-cols-2">
          {APPS.map((a) => (
            <li key={a.nombre} className="tarjeta flex flex-col p-5">
              <div className="flex items-center gap-3">
                <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-xl font-titulo text-2xl text-white"
                  style={{ backgroundColor: a.color }}>{a.inicial}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-extrabold">{a.nombre}</p>
                  <span className="inline-block rounded-full bg-limon/40 px-2 py-0.5 text-xs font-bold text-tinta">Próximamente</span>
                </div>
              </div>
              <p className="mt-3 flex-1 text-sm text-suave">
                Recibí los pedidos de {a.nombre} en Mesa Match, sin tablet aparte. Se suman a tus ventas y reportes.
              </p>
              <button className="btn-secundario mt-4 w-full" disabled>Conectar</button>
            </li>
          ))}
        </ul>

        <p className="mt-4 text-sm text-suave">
          Estamos trabajando en estas conexiones. Te vamos a avisar cuando estén listas para activar.
        </p>
      </section>
    </div>
  );
}
