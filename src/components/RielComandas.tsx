"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Riel de comandas (hecho a mano): la barra de acero de una cocina con los tickets colgados de sus broches.
 * Cada tanto entra una comanda nueva por la izquierda y corre a las demás; la más vieja se cae por la derecha.
 * Al tocar una comanda se sella "Listo" y se va.
 */
interface Ticket { id: number; mesa: string; hora: string; items: string[]; nota?: string }

const PEDIDOS: Omit<Ticket, "id" | "hora">[] = [
  { mesa: "Mesa 4", items: ["1 vasito 1/4 kg", "  pistacho, dulce de leche", "2 flat white"] },
  { mesa: "Mesa 7", items: ["1 affogato", "1 cucurucho", "  limón, frutilla"] },
  { mesa: "Mostrador", items: ["1 kg de helado", "  chocolate amargo, sambayón"], nota: "para llevar" },
  { mesa: "Mesa 12", items: ["2 muzzarella", "1 fainá"], nota: "sin aceitunas" },
  { mesa: "Mesa 2", items: ["2 cortados", "3 medialunas"] },
  { mesa: "Mesa 9", items: ["2 negronis", "1 tabla de quesos"] },
  { mesa: "Mesa 5", items: ["1 burger doble", "  sin cebolla, extra cheddar"], nota: "punto medio" },
  { mesa: "Mesa 3", items: ["1 submarino", "2 tostados"] },
];

const VISIBLES = 7;
let siguiente = 0;
const nuevo = (minuto: number): Ticket => {
  const p = PEDIDOS[siguiente % PEDIDOS.length];
  siguiente++;
  return { ...p, id: siguiente, hora: `21:${String(minuto % 60).padStart(2, "0")}` };
};

export function RielComandas() {
  const [tickets, setTickets] = useState<Ticket[]>(() => { siguiente = 0; return Array.from({ length: VISIBLES }, (_, i) => nuevo(8 + i)).reverse(); });
  const [listos, setListos] = useState<Set<number>>(new Set());
  const [entrando, setEntrando] = useState(true);
  const minuto = useRef(15);

  useEffect(() => {
    const t0 = setTimeout(() => setEntrando(false), 60);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return () => clearTimeout(t0);
    const t = setInterval(() => {
      minuto.current += 1;
      setTickets((l) => [nuevo(minuto.current), ...l].slice(0, VISIBLES));
    }, 4200);
    return () => { clearTimeout(t0); clearInterval(t); };
  }, []);

  function despachar(id: number) {
    setListos((s) => new Set(s).add(id));
    setTimeout(() => {
      setTickets((l) => l.filter((x) => x.id !== id));
      setListos((s) => { const n = new Set(s); n.delete(id); return n; });
    }, 900);
  }

  return (
    <div className="rc" aria-label="Riel de comandas de la cocina. Tocá una comanda para despacharla.">
      <div aria-hidden className="rc-barra" />
      <ul className="rc-lista">
        {tickets.map((t, i) => (
          <li key={t.id} className={`rc-ticket ${listos.has(t.id) ? "rc-listo" : ""} ${entrando ? "rc-oculto" : ""}`}
            style={{ "--pos": i, "--giro": `${((t.id * 37) % 7) - 3}deg`, transitionDelay: entrando ? "0s" : `${i * 0.08}s` } as React.CSSProperties}>
            <button type="button" onClick={() => despachar(t.id)} className="rc-papel" aria-label={`${t.mesa}: ${t.items.join(", ")}. Despachar.`}>
              <span aria-hidden className="rc-broche" />
              <span className="rc-cabeza"><b>{t.mesa}</b><span>{t.hora}</span></span>
              {t.items.map((x) => <span key={x} className={x.startsWith("  ") ? "rc-detalle" : "rc-item"}>{x.trim()}</span>)}
              {t.nota && <span className="rc-nota">{t.nota}</span>}
              <span aria-hidden className="rc-sello">Listo</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
