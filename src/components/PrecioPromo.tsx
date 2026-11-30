import { precio } from "@/lib/formato";
import { precioBase, type PromoVigente } from "@/lib/promos";
import type { ProductoPublico } from "@/lib/tipos";

/** Precio de un producto en la carta: con promo unitaria, el precio viejo tachado; con NxM, la etiqueta (2x1). */
export function PrecioProducto({ producto, className = "" }: { producto: ProductoPublico; className?: string }) {
  const promo = producto.promo;
  const conDescuento = promo && promo.tipo !== "nxm";
  return (
    <p className={`flex flex-wrap items-center gap-x-2 gap-y-1 font-extrabold ${className}`}>
      <span className="text-frutilla">{precio(precioBase(producto))}</span>
      {conDescuento && <s className="text-sm font-bold text-suave">{precio(producto.precio)}</s>}
      {promo && <span className="rounded-full bg-limon/40 px-2 py-0.5 text-xs text-tinta">{promo.etiqueta}</span>}
    </p>
  );
}

/** Franja "Promos de hoy" arriba de la carta. */
export function FranjaPromos({ promos }: { promos: PromoVigente[] }) {
  return (
    <section aria-label="Promos de hoy" className="tarjeta p-4">
      <h2 className="font-titulo text-2xl">Promos de hoy</h2>
      <ul className="mt-2 space-y-2">
        {promos.map((p) => (
          <li key={p.id} className="flex items-center gap-3">
            <span className="shrink-0 rounded-full bg-limon/50 px-2.5 py-1 text-sm font-extrabold">{p.etiqueta}</span>
            <span className="min-w-0 text-sm">
              <b className="block">{p.nombre}</b>
              <span className="text-suave">
                {p.en ? `En ${p.en}` : ""}{p.hasta_hora ? `${p.en ? ", " : ""}hasta las ${p.hasta_hora}` : ""}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
