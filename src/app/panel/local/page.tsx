"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { supabase } from "@/lib/supabase";
import { mensajeError } from "@/lib/formato";
import { usePanel } from "@/components/PanelContexto";
import { Apariencia } from "@/components/Apariencia";
import { Equipo } from "@/components/Equipo";
import type { Mesa, Usuario } from "@/lib/tipos";
import { urlPublica } from "@/lib/url";
import { descargarPdf, descargarPng, type DatosTarjeta } from "@/lib/tarjetaQr";
import { Download, FileText, Printer } from "lucide-react";


export default function Local() {
  const { negocio, usuario } = usePanel();
  const [mesas, setMesas] = useState<Mesa[]>([]);
  const [equipo, setEquipo] = useState<Usuario[]>([]);
  const [qrs, setQrs] = useState<Record<string, string>>({});
  const [cantidad, setCantidad] = useState(1);
  // Número de la primera mesa nueva. Vacío = sigue después de la más alta.
  const [desdeNumero, setDesdeNumero] = useState("");
  const [error, setError] = useState("");
  const [bajando, setBajando] = useState<string | null>(null);
  // Mesa que se imprime sola (null = se imprimen todas las activas).
  const [soloMesa, setSoloMesa] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const sb = supabase();
    const [m, u] = await Promise.all([
      sb.from("mesas").select("*").order("numero"),
      sb.from("usuarios").select("*").order("nombre"),
    ]);
    const lista = (m.data ?? []) as Mesa[];
    setMesas(lista); setEquipo(u.data ?? []);
    const base = urlPublica();
    const pares = await Promise.all(lista.map(async (x) =>
      [x.id, await QRCode.toDataURL(`${base}/m/${x.codigo}`, { margin: 1, width: 360, color: { dark: "#2b1d16" } })] as const));
    setQrs(Object.fromEntries(pares));
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  async function agregarMesas() {
    setError("");
    const desde = Number(desdeNumero) >= 1 ? Math.floor(Number(desdeNumero)) : proximo;
    const filas = Array.from({ length: cantidad }, (_, i) => ({ negocio_id: negocio.id, numero: desde + i }));
    const { error } = await supabase().from("mesas").insert(filas);
    if (error) setError(mensajeError(error));
    else setDesdeNumero("");
    cargar();
  }

  const proximo = Math.max(0, ...mesas.map((m) => m.numero)) + 1;
  const datos = (m: Mesa): DatosTarjeta => ({ local: negocio.nombre, numero: m.numero, url: `${urlPublica()}/m/${m.codigo}` });
  const activas = mesas.filter((m) => m.activa);

  async function bajar(clave: string, tarea: () => Promise<void>) {
    setBajando(clave); setError("");
    try { await tarea(); } catch { setError("No se pudo generar el archivo. Probá de nuevo."); }
    setBajando(null);
  }

  function imprimir(id: string | null) {
    setSoloMesa(id);
    // Se espera a que la pantalla oculte las otras mesas antes de abrir la ventana de impresión.
    setTimeout(() => { window.print(); setSoloMesa(null); }, 50);
  }

  async function alternarMesa(m: Mesa) {
    await supabase().from("mesas").update({ activa: !m.activa }).eq("id", m.id);
    cargar();
  }

  return (
    <div>
      <div className="no-imprimir mb-4"><Apariencia negocio={negocio} /></div>
      <section className="no-imprimir mb-8 grid gap-4 md:grid-cols-2">
        <Equipo negocio={negocio} yo={usuario} equipo={equipo} onCambio={cargar} />
        <div className="tarjeta p-5">
          <h2 className="font-titulo text-xl">Mesas</h2>
          <p className="mt-1 text-sm text-suave">Cada mesa tiene su QR. Imprimilos y pegalos en las mesas.</p>
          <div className="mt-4 flex flex-wrap items-end gap-2">
            <label className="text-xs font-semibold text-suave">Cantidad
              <input type="number" min={1} max={50} className="campo mt-1 block w-20" value={cantidad} onChange={(e) => setCantidad(Math.max(1, Math.min(50, Number(e.target.value))))} />
            </label>
            <label className="text-xs font-semibold text-suave">Desde el N°
              <input type="number" min={1} className="campo mt-1 block w-24" placeholder={String(proximo)} value={desdeNumero} onChange={(e) => setDesdeNumero(e.target.value)} />
            </label>
            <button className="btn-primario" onClick={agregarMesas}>Agregar mesas</button>
          </div>
          <p className="mt-2 text-xs text-suave">Podés usar los números que ya tienen tus mesas (por ejemplo 100 o 101). El plano del salón se arma en “Mesas”.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button className="btn-secundario px-3" disabled={activas.length === 0} onClick={() => imprimir(null)}>
              <Printer aria-hidden size={18} /> Imprimir todos
            </button>
            <button className="btn-secundario px-3" disabled={activas.length === 0 || bajando !== null}
              onClick={() => bajar("todas", () => descargarPdf(activas.map(datos), negocio.nombre))}>
              <FileText aria-hidden size={18} /> {bajando === "todas" ? "Armando PDF…" : "Bajar PDF"}
            </button>
          </div>
          <p className="mt-2 text-xs text-suave">El PDF trae 4 QR por hoja A4, con líneas para recortar.</p>
          {error && <p role="alert" className="mt-3 text-sm text-frutilla-osc">{error}</p>}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-3">
        {mesas.map((m) => (
          <div key={m.id} className={`tarjeta break-inside-avoid p-4 text-center ${m.activa ? "" : "opacity-40 print:hidden"} ${soloMesa && soloMesa !== m.id ? "print:hidden" : ""}`}>
            <p className="text-sm font-semibold text-suave">{negocio.nombre}</p>
            <p className="font-titulo text-3xl">Mesa {m.numero}</p>
            {m.nombre && <p className="text-sm text-suave">{m.nombre}</p>}
            {qrs[m.id] && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qrs[m.id]} alt={`QR mesa ${m.numero}`} className="mx-auto my-2 w-full max-w-[180px]" />
            )}
            <p className="text-sm">Escaneá para ver la carta y pedir</p>
            {m.activa && (
              <div className="no-imprimir mt-3 flex flex-wrap justify-center gap-1.5">
                <button className="inline-flex items-center gap-1 rounded-full border border-borde px-2.5 py-1 text-xs font-bold hover:bg-crema"
                  title="Imprimir solo esta mesa" onClick={() => imprimir(m.id)}>
                  <Printer aria-hidden size={14} /> Imprimir
                </button>
                <button className="inline-flex items-center gap-1 rounded-full border border-borde px-2.5 py-1 text-xs font-bold hover:bg-crema disabled:opacity-50"
                  title="Bajar como imagen" disabled={bajando !== null} onClick={() => bajar(`png-${m.id}`, () => descargarPng(datos(m)))}>
                  <Download aria-hidden size={14} /> PNG
                </button>
                <button className="inline-flex items-center gap-1 rounded-full border border-borde px-2.5 py-1 text-xs font-bold hover:bg-crema disabled:opacity-50"
                  title="Bajar como PDF" disabled={bajando !== null} onClick={() => bajar(`pdf-${m.id}`, () => descargarPdf([datos(m)], negocio.nombre))}>
                  <Download aria-hidden size={14} /> PDF
                </button>
              </div>
            )}
            <div className="no-imprimir mt-2 flex justify-center gap-3 text-sm">
              <a className="text-frutilla underline" href={`${urlPublica()}/m/${m.codigo}`} target="_blank">Probar</a>
              <button className="text-suave underline" onClick={() => alternarMesa(m)}>{m.activa ? "Desactivar" : "Activar"}</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
