"use client";
// /admin → Correos: la administradora edita los textos de los correos que manda Mesa Match, con vista previa.
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { mensajeError } from "@/lib/formato";
import { AYUDA_VARIABLES, EJEMPLO, PLANTILLAS_BASE, armarCorreo, type Plantilla } from "@/lib/correos";

type Texto = Pick<Plantilla, "asunto" | "titulo" | "cuerpo" | "boton">;

export function CorreosAdmin() {
  const [textos, setTextos] = useState<Record<string, Texto> | null>(null);
  const [error, setError] = useState("");
  const [clave, setClave] = useState(PLANTILLAS_BASE[0].clave);
  const [ed, setEd] = useState<Texto | null>(null);
  const [mensaje, setMensaje] = useState("");
  const [guardando, setGuardando] = useState(false);
  const cuerpoRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    supabase().from("plantillas_correo").select("clave, asunto, titulo, cuerpo, boton").then(({ data, error }) => {
      if (error) return setError("Todavía no está la tabla de correos en la base. Hay que aplicar la migración de plantillas.");
      setTextos(Object.fromEntries((data ?? []).map((t) => [t.clave, { asunto: t.asunto, titulo: t.titulo, cuerpo: t.cuerpo, boton: t.boton }])));
    });
  }, []);

  const meta = PLANTILLAS_BASE.find((p) => p.clave === clave)!;
  useEffect(() => {
    if (!textos) return;
    const t = textos[clave] ?? meta;
    setEd({ asunto: t.asunto, titulo: t.titulo, cuerpo: t.cuerpo, boton: t.boton });
    setMensaje("");
  }, [clave, textos, meta]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!ed) return;
    setGuardando(true); setMensaje("");
    const { error } = await supabase().from("plantillas_correo")
      .update({ ...ed, actualizado_at: new Date().toISOString() }).eq("clave", clave);
    setGuardando(false);
    if (error) return setMensaje(mensajeError(error));
    setTextos((t) => ({ ...(t ?? {}), [clave]: ed }));
    setMensaje("Guardado. Los próximos correos salen con este texto.");
  }

  function insertar(variable: string) {
    if (!ed) return;
    const el = cuerpoRef.current;
    const marca = `{${variable}}`;
    const i = el?.selectionStart ?? ed.cuerpo.length, f = el?.selectionEnd ?? ed.cuerpo.length;
    setEd({ ...ed, cuerpo: ed.cuerpo.slice(0, i) + marca + ed.cuerpo.slice(f) });
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(i + marca.length, i + marca.length); });
  }

  const guardado = textos?.[clave];
  const cambiado = !!(ed && guardado && (["asunto", "titulo", "cuerpo", "boton"] as const).some((k) => ed[k] !== guardado[k]));
  const vista = ed ? armarCorreo(ed, EJEMPLO) : null;

  return (
    <div>
      <h1 className="font-titulo text-3xl">Correos</h1>
      <p className="mt-1 max-w-2xl text-suave">
        Los textos de los correos que manda Mesa Match. Escribí <b>{"{variable}"}</b> para poner un dato, <b>**así**</b> para negrita
        y dejá una línea en blanco entre párrafos.
      </p>
      {error && <p role="alert" className="tarjeta mt-4 p-4 font-semibold text-frutilla-osc">{error}</p>}

      <div className="mt-5 grid gap-5 xl:grid-cols-[260px_1fr]">
        <ul className="space-y-2" aria-label="Correos">
          {(["cliente", "admin"] as const).map((grupo) => (
            <li key={grupo}>
              <p className="px-1 pb-1 text-xs font-bold text-suave">{grupo === "cliente" ? "A tus clientes" : "A vos"}</p>
              <ul className="space-y-1">
                {PLANTILLAS_BASE.filter((p) => p.para === grupo).map((p) => (
                  <li key={p.clave}>
                    <button type="button" onClick={() => setClave(p.clave)} aria-current={clave === p.clave ? "true" : undefined}
                      className={`w-full rounded-lg border px-3 py-2 text-left text-sm ${clave === p.clave ? "border-choco bg-choco text-white" : "border-borde bg-papel"}`}>
                      <b className="block">{p.nombre}</b>
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>

        {ed && (
          <div className="grid gap-5 lg:grid-cols-2">
            <form onSubmit={guardar} className="tarjeta space-y-3 p-5">
              <div>
                <h2 className="font-titulo text-xl">{meta.nombre}</h2>
                <p className="text-sm text-suave">{meta.descripcion}</p>
              </div>
              <label className="block"><span className="etiqueta">Asunto</span>
                <input className="campo" value={ed.asunto} maxLength={200} required onChange={(e) => setEd({ ...ed, asunto: e.target.value })} /></label>
              <label className="block"><span className="etiqueta">Título</span>
                <input className="campo" value={ed.titulo} maxLength={200} onChange={(e) => setEd({ ...ed, titulo: e.target.value })} /></label>
              <label className="block"><span className="etiqueta">Texto</span>
                <textarea ref={cuerpoRef} className="campo min-h-48" value={ed.cuerpo} maxLength={5000} required
                  onChange={(e) => setEd({ ...ed, cuerpo: e.target.value })} /></label>
              <div>
                <p className="etiqueta">Datos que podés usar (tocá para agregar)</p>
                <div className="flex flex-wrap gap-1.5">
                  {meta.variables.filter((v) => v !== "enlace").map((v) => (
                    <button key={v} type="button" onClick={() => insertar(v)} title={AYUDA_VARIABLES[v]}
                      className="rounded-full border border-borde bg-papel px-2.5 py-1 font-mono text-xs">{`{${v}}`}</button>
                  ))}
                </div>
              </div>
              <label className="block"><span className="etiqueta">Texto del botón (vacío = sin botón)</span>
                <input className="campo" value={ed.boton} maxLength={60} onChange={(e) => setEd({ ...ed, boton: e.target.value })} /></label>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button className="btn-primario" disabled={guardando || !cambiado}>{guardando ? "Guardando…" : "Guardar"}</button>
                <button type="button" className="btn-secundario"
                  onClick={() => setEd({ asunto: meta.asunto, titulo: meta.titulo, cuerpo: meta.cuerpo, boton: meta.boton })}>
                  Volver al texto original
                </button>
                {mensaje && <span role="status" className="text-sm text-suave">{mensaje}</span>}
              </div>
            </form>

            <section aria-label="Vista previa" className="tarjeta overflow-hidden">
              <div className="border-b border-borde px-4 py-3 text-sm">
                <p className="text-suave">Vista previa con datos de ejemplo</p>
                <p className="mt-1"><b>Asunto:</b> {vista?.asunto}</p>
              </div>
              <iframe title="Vista previa del correo" srcDoc={vista?.html} sandbox="" className="h-[560px] w-full bg-white" />
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
