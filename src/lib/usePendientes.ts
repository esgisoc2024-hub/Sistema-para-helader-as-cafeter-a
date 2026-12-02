"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

/**
 * Lo que espera atención, para marcarlo en el menú:
 *  - comandas: pedidos que entraron y nadie empezó todavía (estado "nuevo", últimas 12 horas).
 *  - llamando: mesas que llaman al mozo o piden la cuenta.
 * Se actualiza en tiempo real, con un respaldo cada 15 s por si se corta la conexión.
 */
export function usePendientes(negocioId: string) {
  const [comandas, setComandas] = useState(0);
  const [llamando, setLlamando] = useState(0);

  const revisar = useCallback(async () => {
    const sb = supabase();
    const desde = new Date(Date.now() - 12 * 3600 * 1000).toISOString();
    const [p, m] = await Promise.all([
      sb.from("pedidos").select("id", { count: "exact", head: true }).eq("estado", "nuevo").gte("creado_at", desde),
      sb.from("mesas").select("id", { count: "exact", head: true }).eq("activa", true).not("llamado_at", "is", null),
    ]);
    if (!p.error) setComandas(p.count ?? 0);
    if (!m.error) setLlamando(m.count ?? 0);
  }, []);

  useEffect(() => {
    revisar();
    const sb = supabase();
    const canal = sb.channel(`menu-${negocioId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "pedidos", filter: `negocio_id=eq.${negocioId}` }, () => revisar())
      .on("postgres_changes", { event: "*", schema: "public", table: "mesas", filter: `negocio_id=eq.${negocioId}` }, () => revisar())
      .subscribe();
    const respaldo = setInterval(revisar, 15000);
    return () => { sb.removeChannel(canal); clearInterval(respaldo); };
  }, [negocioId, revisar]);

  return { comandas, llamando };
}
