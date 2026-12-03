"use client";
// Ajustes de la comandera de esta computadora + hoja de prueba + cómo hacer que imprima sin preguntar.
import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import {
  AJUSTES_INICIALES, alCambiarAjustes, guardarAjustes, imprimirComandas, leerAjustes, pedidoDePrueba, type AjustesComandera,
} from "@/lib/comandera";

export function useAjustesComandera() {
  const [a, setA] = useState<AjustesComandera>(AJUSTES_INICIALES);
  useEffect(() => { setA(leerAjustes()); return alCambiarAjustes(() => setA(leerAjustes())); }, []);
  return a;
}

export function AjustesComandera({ local, sector }: { local: string; sector: string }) {
  const a = useAjustesComandera();
  const cambiar = (c: Partial<AjustesComandera>) => guardarAjustes({ ...a, ...c });
  const opcion = (activa: boolean) =>
    `rounded-xl border px-3 py-2 text-sm font-bold ${activa ? "border-frutilla bg-rubor text-frutilla-osc" : "border-borde bg-papel"}`;

  return (
    <div className="space-y-4">
      <div>
        <p className="etiqueta">Ancho del papel</p>
        <div className="flex gap-2">
          {([80, 58] as const).map((w) => (
            <button key={w} type="button" aria-pressed={a.ancho === w} className={opcion(a.ancho === w)} onClick={() => cambiar({ ancho: w })}>
              {w} mm {w === 80 ? "(la más común)" : "(chica)"}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="etiqueta">Copias de cada comanda</p>
        <div className="flex gap-2">
          {([1, 2, 3] as const).map((n) => (
            <button key={n} type="button" aria-pressed={a.copias === n} className={opcion(a.copias === n)} onClick={() => cambiar({ copias: n })}>{n}</button>
          ))}
        </div>
      </div>

      <label className="flex items-start gap-3">
        <input type="checkbox" className="mt-0.5 h-5 w-5 accent-current" checked={a.automatica} onChange={(e) => cambiar({ automatica: e.target.checked })} />
        <span>
          <span className="block font-bold">Imprimir sola cada comanda nueva</span>
          <span className="block text-sm text-suave">
            Mientras la pantalla de {sector} esté abierta en esta computadora. Activala en una sola computadora para que no salga repetida.
          </span>
        </span>
      </label>

      <label className="flex items-center gap-3">
        <input type="checkbox" className="h-5 w-5 accent-current" checked={a.letraGrande} onChange={(e) => cambiar({ letraGrande: e.target.checked })} />
        <span className="font-bold">Letra más grande</span>
      </label>

      <button type="button" className="btn-secundario w-full" onClick={() => imprimirComandas([pedidoDePrueba(sector)], local, a)}>
        <Printer aria-hidden size={18} /> Imprimir hoja de prueba
      </button>

      <details className="rounded-2xl bg-borde/30 p-3 text-sm">
        <summary className="cursor-pointer font-bold">Cómo conectar la comandera y que imprima sin preguntar</summary>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-suave">
          <li>Instalá la comandera en la computadora de {sector.toLowerCase()} con el driver del fabricante (Epson, Hasar, 3nStar, Xprinter, Gadnic, etc.), por USB o por red.</li>
          <li>Ponela como impresora predeterminada y elegí el papel de {a.ancho} mm en sus preferencias.</li>
          <li>Tocá “Imprimir hoja de prueba”. En la ventana de impresión elegí la comandera, márgenes “Ninguno” y sacá “Encabezados y pies de página”.</li>
          <li>
            Para que salga sola, sin ventana: hacé un acceso directo de Google Chrome y al final de “Destino” agregá{" "}
            <code className="rounded bg-papel px-1 font-mono text-tinta">--kiosk-printing</code>. Abrí Mesa Match siempre desde ese acceso directo.
          </li>
        </ol>
      </details>
    </div>
  );
}
