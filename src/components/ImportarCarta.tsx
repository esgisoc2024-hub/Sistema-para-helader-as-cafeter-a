"use client";
// Carta → "Cargar en bloque": pegar la lista desde Excel / Google Sheets o subir un CSV,
// ver cómo queda y guardar todo junto (importar_carta).
import { useMemo, useState } from "react";
import { Download, FileUp, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { mensajeError, precio } from "@/lib/formato";
import { PLANTILLA_CSV, leerPlanilla } from "@/lib/planilla";

export function ImportarCarta({ premium, existentes, onCerrar, onListo }: {
  premium: boolean;
  existentes: { nombre: string; categoria: string }[];
  onCerrar: () => void;
  onListo: (resumen: string) => void;
}) {
  const [texto, setTexto] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const filas = useMemo(() => leerPlanilla(texto), [texto]);
  const malas = filas.filter((f) => f.error);
  const buenas = filas.filter((f) => !f.error);
  const ya = new Set(existentes.map((e) => `${e.categoria.toLowerCase()}|${e.nombre.toLowerCase()}`));
  const esNuevo = (f: { nombre: string; categoria: string }) => !ya.has(`${f.categoria.toLowerCase()}|${f.nombre.toLowerCase()}`);
  const conCosto = buenas.some((f) => f.costo !== null);

  async function leerArchivo(archivo: File) {
    setError("");
    if (/\.(xlsx?|ods|numbers)$/i.test(archivo.name)) {
      return setError("Ese archivo es de Excel. Guardalo como CSV (Archivo › Guardar como › CSV) o copiá las celdas y pegalas acá.");
    }
    setTexto(await archivo.text());
  }

  async function guardar() {
    setGuardando(true); setError("");
    const { data, error } = await supabase().rpc("importar_carta", {
      p_filas: buenas.map((f) => ({ nombre: f.nombre, categoria: f.categoria, precio: f.precio, descripcion: f.descripcion, costo: f.costo })),
    });
    setGuardando(false);
    if (error) return setError(mensajeError(error));
    const r = data as { creados: number; actualizados: number; categorias: number; costos: number };
    onListo([
      r.creados && `${r.creados} productos nuevos`, r.actualizados && `${r.actualizados} actualizados`,
      r.categorias && `${r.categorias} categorías nuevas`, r.costos && `${r.costos} costos`,
    ].filter(Boolean).join(", ") || "Sin cambios");
  }

  const plantilla = `data:text/csv;charset=utf-8,${encodeURIComponent("﻿" + PLANTILLA_CSV)}`;
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-tinta/30 p-4" onClick={onCerrar}>
      <div role="dialog" aria-labelledby="imp-titulo" onClick={(e) => e.stopPropagation()}
        className="tarjeta flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden bg-crema">
        <div className="flex items-start gap-3 border-b border-borde p-5">
          <div className="flex-1">
            <h2 id="imp-titulo" className="font-titulo text-xl">Cargar productos en bloque</h2>
            <p className="mt-1 text-sm text-suave">
              Copiá las filas de tu Excel o Google Sheets y pegalas acá. Columnas: <b>nombre, categoría, precio</b>, descripción y costo (opcionales).
              Si el producto ya existe en esa categoría se actualiza el precio.
            </p>
          </div>
          <button aria-label="Cerrar" onClick={onCerrar} className="grid h-8 w-8 place-items-center rounded-lg text-suave"><X size={18} /></button>
        </div>

        <div className="overflow-y-auto p-5">
          <textarea aria-label="Lista de productos" className="campo h-36 font-mono text-sm" value={texto} onChange={(e) => setTexto(e.target.value)}
            placeholder={"Muzzarella\tPizzas\t9500\nFugazzeta\tPizzas\t11000\nCoca-Cola 500 ml\tBebidas\t2500"} />
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <label className="btn-secundario cursor-pointer px-3 py-1.5 text-sm">
              <FileUp aria-hidden size={16} /> Subir CSV
              <input type="file" accept=".csv,.txt,.tsv,.xlsx,.xls" className="sr-only" onChange={(e) => e.target.files?.[0] && leerArchivo(e.target.files[0])} />
            </label>
            <a href={plantilla} download="carta-mesa-match.csv" className="btn-secundario px-3 py-1.5 text-sm"><Download aria-hidden size={16} /> Bajar planilla de ejemplo</a>
            {texto && <button className="ml-auto text-suave underline" onClick={() => setTexto("")}>Borrar</button>}
          </div>
          {conCosto && !premium && <p className="mt-3 rounded-xl bg-rubor/60 p-3 text-sm">Los costos se guardan solo con el plan Mesa Match PRO. Los productos y precios sí se cargan.</p>}

          {filas.length > 0 && (
            <>
              <p className="mt-4 text-sm font-bold">
                {buenas.length} {buenas.length === 1 ? "producto listo" : "productos listos"}
                {malas.length > 0 && <span className="text-frutilla-osc"> · {malas.length} con errores (no se cargan)</span>}
              </p>
              <div className="mt-2 overflow-x-auto rounded-2xl border border-borde bg-papel">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase tracking-wide text-suave">
                    <tr><th className="px-3 py-2">Fila</th><th className="px-3 py-2">Producto</th><th className="px-3 py-2">Categoría</th>
                      <th className="px-3 py-2 text-right">Precio</th><th className="px-3 py-2 text-right">Costo</th><th className="px-3 py-2"></th></tr>
                  </thead>
                  <tbody className="divide-y divide-borde">
                    {filas.slice(0, 200).map((f) => (
                      <tr key={f.fila} className={f.error ? "bg-frutilla/5" : ""}>
                        <td className="px-3 py-1.5 text-suave">{f.fila}</td>
                        <td className="px-3 py-1.5 font-semibold">{f.nombre || "—"}{f.descripcion && <span className="block text-xs font-normal text-suave">{f.descripcion}</span>}</td>
                        <td className="px-3 py-1.5">{f.categoria || "—"}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{f.precio !== null && !Number.isNaN(f.precio) ? precio(f.precio) : "—"}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums text-suave">{f.costo !== null ? precio(f.costo) : ""}</td>
                        <td className="px-3 py-1.5 text-xs font-bold">
                          {f.error ? <span className="text-frutilla-osc">{f.error}</span>
                            : esNuevo(f) ? <span className="text-suave">Nuevo</span> : <span>Actualiza</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {filas.length > 200 && <p className="mt-1 text-xs text-suave">Se muestran las primeras 200 filas.</p>}
            </>
          )}
          {error && <p role="alert" className="mt-3 text-sm text-frutilla-osc">{error}</p>}
        </div>

        <div className="flex gap-2 border-t border-borde p-4">
          <button className="btn-secundario ml-auto" onClick={onCerrar}>Cancelar</button>
          <button className="btn-primario" disabled={!buenas.length || buenas.length > 500 || guardando} onClick={guardar}>
            {guardando ? "Guardando…" : buenas.length > 500 ? "Máximo 500 por vez" : `Cargar ${buenas.length || ""} productos`}
          </button>
        </div>
      </div>
    </div>
  );
}
