"use client";

import { useEffect, useState } from "react";

/**
 * Impresora térmica de comandas (hecha a mano, sin librerías):
 * el papel sube por la ranura a saltitos, se corta y entra la comanda siguiente.
 * Tocándola imprime otra al instante. Con "menos movimiento" muestra el ticket quieto.
 */
interface Comanda {
  mesa: string; hora: string; numero: string; origen: string;
  items: { cant: number; nombre: string; detalle?: string }[];
}

const COMANDAS: Comanda[] = [
  { mesa: "MESA 4", hora: "21:14", numero: "0412", origen: "Pidió desde el QR",
    items: [{ cant: 1, nombre: "VASITO 1/4 KG", detalle: "Pistacho · Dulce de leche" }, { cant: 2, nombre: "FLAT WHITE", detalle: "Leche de almendras" }] },
  { mesa: "MESA 7", hora: "21:16", numero: "0413", origen: "Pidió desde el QR",
    items: [{ cant: 1, nombre: "AFFOGATO" }, { cant: 1, nombre: "CUCURUCHO", detalle: "Limón · Frutilla" }] },
  { mesa: "MOSTRADOR", hora: "21:17", numero: "0414", origen: "Para llevar",
    items: [{ cant: 1, nombre: "1 KG DE HELADO", detalle: "Chocolate amargo · Sambayón · Menta" }] },
  { mesa: "MESA 2", hora: "21:19", numero: "0415", origen: "Cargado por el mozo",
    items: [{ cant: 2, nombre: "CORTADO" }, { cant: 3, nombre: "MEDIALUNAS" }] },
];

const CICLO = 6500; // ms por comanda

export function ImpresoraComandas({ className = "" }: { className?: string }) {
  const [i, setI] = useState(0);
  const [vuelta, setVuelta] = useState(0); // fuerza reiniciar la animación al tocar

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => setI((x) => (x + 1) % COMANDAS.length), CICLO);
    return () => clearTimeout(t);
  }, [i, vuelta]);

  const c = COMANDAS[i];
  const imprimirOtra = () => { setI((x) => (x + 1) % COMANDAS.length); setVuelta((v) => v + 1); };

  return (
    <button type="button" onClick={imprimirOtra} className={`ic ${className}`}
      aria-label={`Impresora de comandas. Imprimiendo ${c.mesa.toLowerCase()}: ${c.items.map((x) => `${x.cant} ${x.nombre.toLowerCase()}`).join(", ")}. Tocá para imprimir otra.`}>
      <span aria-hidden className="ic-zona">
        <span key={`${i}-${vuelta}`} className="ic-papel">
          <span className="ic-fila"><b>{c.mesa}</b><span>{c.hora}</span></span>
          <span className="ic-corte" />
          {c.items.map((x) => (
            <span key={x.nombre} className="ic-item">
              <b>{x.cant} × {x.nombre}</b>
              {x.detalle && <span className="ic-detalle">{x.detalle}</span>}
            </span>
          ))}
          <span className="ic-corte" />
          <span className="ic-fila"><span>{c.origen}</span><span>#{c.numero}</span></span>
        </span>
      </span>
      <span aria-hidden className="ic-cuerpo">
        <span className="ic-ranura" />
        <span className="ic-frente">
          <span className="ic-marca">Mesa Match</span>
          <span className="ic-luz" key={`luz-${i}-${vuelta}`} />
        </span>
      </span>
    </button>
  );
}
