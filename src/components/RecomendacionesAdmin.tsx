"use client";
// /admin → Recomendaciones: quién recomendó a quién y los premios para aprobar.
// "Aplicar" devuelve por Mercado Pago el % del premio sobre el último pago del local (función "recomendaciones").
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { fechaCorta, mensajeError, precio } from "@/lib/formato";
import type { PremioAdmin, RecomendacionAdmin } from "@/lib/recomendaciones";

const ERRORES_MP: Record<string, string> = {
  mp_no_configurado: "Falta configurar Mercado Pago en el servidor.",
  mp_rechazo: "Mercado Pago rechazó la devolución. Probá de nuevo en un rato o hacela a mano.",
  no_se_pudo_guardar: "La devolución se hizo pero no se pudo marcar. Avisale a soporte antes de volver a tocar.",
};

export function RecomendacionesAdmin() {
  const [datos, setDatos] = useState<{ recomendaciones: RecomendacionAdmin[]; premios: PremioAdmin[] } | null>(null);
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState("");

  const cargar = useCallback(async () => {
    const { data, error } = await supabase().rpc("admin_recomendaciones");
    if (error) { setAviso(/function|does not exist/i.test(error.message) ? "Todavía no está la migración de recomendaciones en la base." : mensajeError(error)); return; }
    setDatos(data as { recomendaciones: RecomendacionAdmin[]; premios: PremioAdmin[] });
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  async function aplicar(p: PremioAdmin) {
    if (!confirm(`¿Devolver el ${p.porcentaje}% de su último pago a ${p.beneficiario} por Mercado Pago?`)) return;
    setOcupado(p.id); setAviso("");
    const { data, error } = await supabase().functions.invoke("recomendaciones", { body: { premio: p.id } });
    if (error || !data?.ok) {
      let codigo = "";
      try { codigo = (await (error as { context?: Response })?.context?.json())?.error ?? ""; } catch { /* sin detalle */ }
      setAviso(ERRORES_MP[codigo] ?? mensajeError(new Error(codigo || "error")));
    } else setAviso(`Listo: se le devolvieron ${precio(data.monto)} a ${data.local}.`);
    setOcupado(""); cargar();
  }
  async function descartar(p: PremioAdmin) {
    if (!confirm(`¿Descartar el premio de ${p.beneficiario}? No se le devuelve nada.`)) return;
    setOcupado(p.id); setAviso("");
    const { error } = await supabase().rpc("admin_descartar_premio", { p_premio: p.id });
    if (error) setAviso(mensajeError(error));
    setOcupado(""); cargar();
  }

  const pendientes = datos?.premios.filter((p) => p.estado === "pendiente") ?? [];
  const resueltos = datos?.premios.filter((p) => p.estado !== "pendiente") ?? [];
  return (
    <div className="max-w-4xl">
      <h1 className="font-titulo text-3xl">Recomendaciones</h1>
      <p className="mt-1 text-suave">
        Cuando un local recomendado paga su primer mes aparecen dos premios: 40% para el que recomendó y 10% para el nuevo.
        Al tocar <b>Aplicar</b> se le devuelve ese porcentaje de su último pago por Mercado Pago.
      </p>
      {aviso && <p role="status" className="tarjeta mt-4 p-4 text-sm font-bold">{aviso}</p>}
      {!datos ? <p className="mt-4 text-suave">{aviso ? "" : "Cargando…"}</p> : (<>
        <h2 className="mt-6 text-lg font-extrabold">Para aprobar <span className="text-suave">({pendientes.length})</span></h2>
        {pendientes.length === 0
          ? <p className="tarjeta mt-2 p-5 text-center text-suave">No hay premios esperando.</p>
          : (
            <ul className="mt-2 space-y-2">
              {pendientes.map((p) => (
                <li key={p.id} className="tarjeta flex flex-wrap items-center gap-3 p-4">
                  <span className="rounded-full bg-frutilla/10 px-2.5 py-1 text-sm font-extrabold text-frutilla-osc">{p.porcentaje}%</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-extrabold">{p.beneficiario}</p>
                    <p className="text-sm text-suave">
                      {p.tipo === "recomendo" ? `Recomendó a ${p.referido}` : "Primer pago con código de recomendación"} · {fechaCorta(p.creado_at)}
                      {!p.beneficiario_paga && " · no tiene débito automático activo"}
                    </p>
                  </div>
                  <button className="btn-secundario px-4 py-2 text-sm" disabled={!!ocupado} onClick={() => descartar(p)}>Descartar</button>
                  <button className="btn-primario px-4 py-2 text-sm" disabled={!!ocupado || !p.beneficiario_paga} onClick={() => aplicar(p)}>
                    {ocupado === p.id ? "Aplicando…" : "Aplicar"}
                  </button>
                </li>
              ))}
            </ul>
          )}

        <h2 className="mt-8 text-lg font-extrabold">Quién recomendó a quién</h2>
        {datos.recomendaciones.length === 0
          ? <p className="tarjeta mt-2 p-5 text-center text-suave">Todavía ningún local se registró con un código.</p>
          : (
            <div className="tarjeta mt-2 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-suave">
                  <tr><th className="px-4 py-2">Local nuevo</th><th className="px-4 py-2">Lo recomendó</th><th className="px-4 py-2">Desde</th><th className="px-4 py-2">Estado</th></tr>
                </thead>
                <tbody className="divide-y divide-borde">
                  {datos.recomendaciones.map((x) => (
                    <tr key={x.nuevo_id}>
                      <td className="px-4 py-2 font-bold">{x.nuevo}</td><td className="px-4 py-2">{x.recomendo}</td>
                      <td className="px-4 py-2">{fechaCorta(x.desde)}</td><td className="px-4 py-2">{x.nuevo_paga ? "Paga" : "En prueba"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

        {resueltos.length > 0 && (<>
          <h2 className="mt-8 text-lg font-extrabold">Ya resueltos</h2>
          <ul className="tarjeta mt-2 divide-y divide-borde">
            {resueltos.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-sm">
                <span className="font-bold">{p.beneficiario}</span>
                <span className="text-suave">{p.porcentaje}% · {p.tipo === "recomendo" ? `por ${p.referido}` : "local nuevo"}</span>
                <span className="ml-auto">{p.estado === "aplicado" ? `Devuelto ${precio(p.monto_devuelto ?? 0)}` : "Descartado"}{p.resuelto_at && ` · ${fechaCorta(p.resuelto_at)}`}</span>
              </li>
            ))}
          </ul>
        </>)}
      </>)}
    </div>
  );
}
