"use client";

import Image, { type StaticImageData } from "next/image";
import { useEffect, useRef, useState } from "react";

/**
 * Órbita de rubros (hecha a mano): las fotos están apiladas en el centro y, al aparecer en pantalla,
 * se abren girando como un obturador hasta formar un círculo. La foto hacia donde apuntás con el mouse
 * (o la que tocás) pasa al frente y en el centro se cuenta cómo usa Mesa Match ese rubro.
 */
export interface Rubro { nombre: string; foto: StaticImageData; alt: string; texto: string }

export function OrbitaRubros({ rubros }: { rubros: Rubro[] }) {
  const caja = useRef<HTMLDivElement>(null);
  const [abierta, setAbierta] = useState(false);
  const [foco, setFoco] = useState(0);
  const n = rubros.length;

  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setAbierta(true); return; }
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setAbierta(true); obs.disconnect(); } }, { threshold: 0.35 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // El ángulo del puntero respecto del centro elige la foto más cercana.
  function apuntar(e: React.PointerEvent) {
    if (e.pointerType !== "mouse" || !abierta) return;
    const r = caja.current!.getBoundingClientRect();
    const x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
    if (Math.hypot(x, y) < r.width * 0.18) return; // en el centro no cambia
    const ang = (Math.atan2(y, x) * 180) / Math.PI + 90; // 0° arriba, sentido horario
    setFoco(((Math.round(ang / (360 / n)) % n) + n) % n);
  }

  const r = rubros[foco];
  return (
    <div ref={caja} className={`ob ${abierta ? "ob-abierta" : ""}`} onPointerMove={apuntar}>
      <ul className="ob-anillo" aria-label="Rubros gastronómicos">
        {rubros.map((x, i) => (
          <li key={x.nombre} className={`ob-item ${i === foco ? "ob-foco" : ""}`}
            style={{ "--a": `${(360 / n) * i}deg`, "--i": i } as React.CSSProperties}>
            <button type="button" className="ob-foto" aria-pressed={i === foco} onClick={() => setFoco(i)} onFocus={() => setFoco(i)}>
              <Image src={x.foto} alt={x.alt} fill sizes="(min-width: 768px) 170px, 26vw" className="object-cover" />
              <span className="sr-only">{x.nombre}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="ob-centro" aria-live="polite">
        <p key={r.nombre} className="ob-centro-texto">
          <span className="ob-nombre">{r.nombre}</span>
          <span className="ob-desc">{r.texto}</span>
        </p>
      </div>
    </div>
  );
}
