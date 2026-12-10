"use client";
// Mesas con una reserva que empieza en menos de 30 minutos (o que está en curso): se muestran "Reservada 21:00".
// Solo locales Premium con reservas; si la función no existe todavía o el local no tiene reservas, no marca nada.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { horaAR } from "@/lib/reservas";

export interface MesaReservada { mesa_id: string; inicio: string; nombre: string; personas: number }

export function useMesasReservadas(activo: boolean) {
  const [reservadas, setReservadas] = useState<Map<string, MesaReservada & { hora: string }>>(new Map());
  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    const cargar = async () => {
      const { data, error } = await supabase().rpc("mesas_reservadas");
      if (!vivo || error) return;
      const m = new Map<string, MesaReservada & { hora: string }>();
      for (const r of (data ?? []) as MesaReservada[]) if (!m.has(r.mesa_id)) m.set(r.mesa_id, { ...r, hora: horaAR(r.inicio) });
      setReservadas(m);
    };
    cargar();
    const t = setInterval(cargar, 60_000);
    return () => { vivo = false; clearInterval(t); };
  }, [activo]);
  return reservadas;
}
