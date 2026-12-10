"use client";
// Al final de la carta del QR: "Reservá tu próxima visita", si el local tiene las reservas prendidas (plan Premium).
import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { supabase } from "@/lib/supabase";

export function ReservarDesdeCarta({ codigo }: { codigo: string }) {
  const [direccion, setDireccion] = useState<string | null>(null);
  useEffect(() => {
    supabase().rpc("reservas_de_mesa", { p_codigo: codigo }).then(({ data, error }) => { if (!error && data) setDireccion(data as string); });
  }, [codigo]);
  if (!direccion) return null;
  return (
    <a href={`/reservar/${direccion}`} className="tarjeta flex items-center gap-3 p-4 transition active:scale-[0.98]">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-frutilla text-white"><CalendarDays size={22} aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-extrabold">Reservá tu próxima visita</span>
        <span className="block text-sm text-suave">Elegí día y hora, y nos escribís por WhatsApp.</span>
      </span>
      <span aria-hidden className="text-xl text-frutilla">→</span>
    </a>
  );
}
