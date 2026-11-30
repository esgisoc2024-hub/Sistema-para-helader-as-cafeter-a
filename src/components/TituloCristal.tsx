"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

/**
 * Título de cristal (hecho a mano, sin librerías):
 *  - el texto está cortado en fragmentos triangulares que se arman al entrar;
 *  - alrededor del cursor los fragmentos se separan un poco, como vidrio agrietado;
 *  - con un clic (o Enter) estalla y vuelve a armarse.
 * Para lectores de pantalla y "menos movimiento" se muestra el texto normal.
 */

const COLUMNAS = 7, FILAS = 3;

// Números pseudoaleatorios fijos (iguales en el servidor y en el navegador).
function azar(semilla: number) {
  let s = semilla;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

interface Fragmento { puntos: [number, number][]; cx: number; cy: number; dx: number; dy: number; giro: number; retraso: number }

function cortar(): Fragmento[] {
  const r = azar(20261130);
  // Vértices de la grilla, movidos al azar (los bordes se estiran para no recortar letras).
  const v: [number, number][][] = [];
  for (let f = 0; f <= FILAS; f++) {
    v.push([]);
    for (let c = 0; c <= COLUMNAS; c++) {
      let x = (c / COLUMNAS) * 100, y = (f / FILAS) * 100;
      if (c > 0 && c < COLUMNAS) x += (r() - 0.5) * (70 / COLUMNAS);
      if (f > 0 && f < FILAS) y += (r() - 0.5) * (60 / FILAS);
      if (c === 0) x = -4; if (c === COLUMNAS) x = 104;
      if (f === 0) y = -12; if (f === FILAS) y = 115;
      v[f].push([x, y]);
    }
  }
  const lista: Fragmento[] = [];
  for (let f = 0; f < FILAS; f++) {
    for (let c = 0; c < COLUMNAS; c++) {
      const a = v[f][c], b = v[f][c + 1], d = v[f + 1][c], e = v[f + 1][c + 1];
      const tris: [number, number][][] = (f + c) % 2 ? [[a, b, e], [a, e, d]] : [[a, b, d], [b, e, d]];
      for (const t of tris) {
        const cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cy = (t[0][1] + t[1][1] + t[2][1]) / 3;
        lista.push({ puntos: t, cx, cy, dx: (r() - 0.5) * 260, dy: (r() - 0.5) * 180, giro: (r() - 0.5) * 70, retraso: r() * 0.45 });
      }
    }
  }
  return lista;
}

type Fase = "inicio" | "armado" | "roto";

export function TituloCristal({ texto, children, className = "" }: { texto: string; children: ReactNode; className?: string }) {
  const fragmentos = useMemo(cortar, []);
  const caja = useRef<HTMLSpanElement>(null);
  const capas = useRef<(HTMLSpanElement | null)[]>([]);
  const [fase, setFase] = useState<Fase>("inicio");
  const [golpe, setGolpe] = useState({ x: 50, y: 50 });
  const [quieto, setQuieto] = useState(false);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setQuieto(true); return; }
    const t = requestAnimationFrame(() => requestAnimationFrame(() => setFase("armado")));
    return () => cancelAnimationFrame(t);
  }, []);

  useEffect(() => {
    if (fase !== "roto") return;
    const t = setTimeout(() => setFase("armado"), 1100);
    return () => clearTimeout(t);
  }, [fase]);

  // Grietas: los fragmentos cerca del cursor se corren un poquito, alejándose de él.
  function mover(e: React.PointerEvent) {
    const r = caja.current?.getBoundingClientRect();
    if (!r || fase !== "armado") return;
    const px = ((e.clientX - r.left) / r.width) * 100, py = ((e.clientY - r.top) / r.height) * 100;
    fragmentos.forEach((f, i) => {
      const el = capas.current[i];
      if (!el) return;
      const ax = (f.cx - px) * r.width / 100, ay = (f.cy - py) * r.height / 100;
      const dist = Math.hypot(ax, ay), radio = 120;
      if (dist < radio) {
        const k = (1 - dist / radio) * 7;
        el.style.translate = `${(ax / (dist || 1)) * k}px ${(ay / (dist || 1)) * k}px`;
        el.style.rotate = `${(ax > 0 ? 1 : -1) * k * 0.35}deg`;
        el.dataset.grieta = "1";
      } else { el.style.translate = ""; el.style.rotate = ""; delete el.dataset.grieta; }
    });
  }
  function soltar() {
    capas.current.forEach((el) => { if (el) { el.style.translate = ""; el.style.rotate = ""; delete el.dataset.grieta; } });
  }
  function romper(x: number, y: number) {
    soltar();
    setGolpe({ x, y });
    setFase("roto");
  }

  if (quieto) return <span className={className}>{children}</span>;

  return (
    <span ref={caja} className={`tc ${className}`} data-fase={fase}
      onPointerMove={mover} onPointerLeave={soltar}
      onClick={(e) => { const r = caja.current!.getBoundingClientRect(); romper(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100); }}>
      <span className="sr-only">{texto}</span>
      {/* Copia invisible que le da el tamaño al título */}
      <span aria-hidden className="tc-medida">{children}</span>
      {fragmentos.map((f, i) => {
        let transform = "none", demora = `${f.retraso}s`;
        if (fase === "inicio") transform = `translate(${f.dx}px, ${f.dy}px) rotate(${f.giro}deg) scale(0.9)`;
        if (fase === "roto") {
          const ax = f.cx - golpe.x, ay = f.cy - golpe.y, d = Math.hypot(ax, ay) || 1;
          const fuerza = 60 + 900 / (d + 8);
          transform = `translate(${(ax / d) * fuerza * 2.2}px, ${(ay / d) * fuerza + 30}px) rotate(${f.giro * 1.6}deg)`;
          demora = "0s";
        }
        return (
          <span key={i} aria-hidden ref={(el) => { capas.current[i] = el; }} className="tc-fragmento"
            style={{ clipPath: `polygon(${f.puntos.map(([x, y]) => `${x}% ${y}%`).join(",")})`, transform, transitionDelay: demora,
              transformOrigin: `${f.cx}% ${f.cy}%` }}>
            {children}
          </span>
        );
      })}
    </span>
  );
}
