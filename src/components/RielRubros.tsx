"use client";

import Image, { type StaticImageData } from "next/image";
import { useState } from "react";

/**
 * Riel de discos (hecho a mano, sin librerías): una fila de fundas en abanico, una por rubro.
 * Al pasar el mouse o elegir una, la funda se levanta y asoma el vinilo girando, con el rubro en la etiqueta.
 * Debajo se cuenta cómo usa Mesa Match ese tipo de local.
 */
export interface Rubro { nombre: string; lado: string; foto: StaticImageData; alt: string; texto: string; color: string }

export function RielRubros({ rubros }: { rubros: Rubro[] }) {
  const [elegido, setElegido] = useState(0);
  const r = rubros[elegido];
  const mitad = (rubros.length - 1) / 2;

  return (
    <div className="rr">
      <ul className="rr-riel" role="tablist" aria-label="Rubros gastronómicos">
        {rubros.map((x, i) => (
          <li key={x.nombre} className="rr-item" style={{ "--giro": `${(i - mitad) * 3.2}deg`, "--alto": `${Math.abs(i - mitad) * 7}px`, zIndex: i === elegido ? 30 : 10 + i } as React.CSSProperties}>
            <button type="button" role="tab" aria-selected={i === elegido} aria-controls="rr-detalle"
              onClick={() => setElegido(i)} onMouseEnter={() => setElegido(i)} className="rr-boton">
              <span aria-hidden className="rr-disco" style={{ "--etiqueta": x.color } as React.CSSProperties}>
                <span className="rr-etiqueta"><b>{x.nombre}</b><small>{x.lado}</small></span>
              </span>
              <span className="rr-funda">
                <Image src={x.foto} alt={x.alt} fill sizes="(min-width: 768px) 240px, 60vw" className="object-cover" />
                <span className="rr-funda-texto"><span className="rr-numero">{String(i + 1).padStart(2, "0")}</span>{x.nombre}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div id="rr-detalle" role="tabpanel" aria-live="polite" className="rr-detalle">
        <p key={r.nombre} className="rr-detalle-texto">
          <span className="lp-titulo text-3xl sm:text-4xl">{r.nombre}.</span>{" "}
          <span className="text-[var(--lp-suave)]">{r.texto}</span>
        </p>
      </div>
    </div>
  );
}
