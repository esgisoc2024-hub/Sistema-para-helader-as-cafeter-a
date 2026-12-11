"use client";
// Menú de la cuenta, arriba a la derecha del panel del dueño: Mi cuenta, Mi plan, Recomendá Mesa Match,
// Tu equipo de marketing (EMUNÁ), Mis locales (solo la administradora) y Salir.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Building2, ChevronDown, CreditCard, Gift, LogOut, Megaphone, UserRound } from "lucide-react";
import type { Negocio, Usuario } from "@/lib/tipos";
import { PORCENTAJE_EMUNA, PORCENTAJE_RECOMIENDA } from "@/lib/recomendaciones";

export function MenuCuenta({ negocio, usuario, esAdmin, onSalir, compacto = false }: {
  negocio: Negocio; usuario: Usuario; esAdmin: boolean; onSalir: () => void; compacto?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const ruta = usePathname();
  useEffect(() => { setAbierto(false); }, [ruta]);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierto(false); };
    document.addEventListener("mousedown", fuera); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fuera); document.removeEventListener("keydown", esc); };
  }, [abierto]);

  const inicial = (usuario.nombre || negocio.nombre).trim().slice(0, 1).toUpperCase();
  const item = "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-bold text-tinta hover:bg-crema";

  return (
    <div ref={caja} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={abierto} onClick={() => setAbierto((a) => !a)}
        className="flex items-center gap-2 rounded-full border border-borde bg-white py-1 pl-1 pr-2 text-sm font-bold shadow-sm hover:bg-crema">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-frutilla text-xs font-extrabold text-white">{inicial}</span>
        {!compacto && <span className="max-w-40 truncate">{usuario.nombre}</span>}
        <ChevronDown aria-hidden size={16} className="text-suave" />
      </button>

      {abierto && (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] animate-entrar rounded-2xl border border-borde bg-white p-2 shadow-xl">
          <div className="border-b border-borde px-3 pb-2 pt-1">
            <p className="truncate font-extrabold">{usuario.nombre}</p>
            <p className="truncate text-xs text-suave">Dueño/a de {negocio.nombre}</p>
          </div>
          <div className="py-1">
            <Link role="menuitem" href="/panel/cuenta" className={item}><UserRound aria-hidden size={18} /> Mi cuenta</Link>
            <Link role="menuitem" href="/panel/suscripcion" className={item}><CreditCard aria-hidden size={18} /> Mi plan</Link>
            <Link role="menuitem" href="/panel/cuenta#recomenda" className={item}>
              <Gift aria-hidden size={18} className="text-frutilla" />
              <span className="flex-1">Recomendá Mesa Match</span>
              <span className="rounded-full bg-frutilla/10 px-2 py-0.5 text-xs font-extrabold text-frutilla-osc">{PORCENTAJE_RECOMIENDA}% off</span>
            </Link>
            <Link role="menuitem" href="/panel/cuenta#marketing" className={item}>
              <Megaphone aria-hidden size={18} />
              <span className="flex-1">Tu equipo de marketing</span>
              <span className="rounded-full bg-frutilla/10 px-2 py-0.5 text-xs font-extrabold text-frutilla-osc">{PORCENTAJE_EMUNA}% off</span>
            </Link>
            {esAdmin && <Link role="menuitem" href="/admin" className={item}><Building2 aria-hidden size={18} /> Mis locales</Link>}
          </div>
          <div className="border-t border-borde pt-1">
            <button role="menuitem" type="button" onClick={onSalir} className={`${item} text-suave`}><LogOut aria-hidden size={18} /> Salir</button>
          </div>
        </div>
      )}
    </div>
  );
}
