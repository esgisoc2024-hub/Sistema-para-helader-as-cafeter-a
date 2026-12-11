// "Recomendá Mesa Match": código de cada local, link para compartir y premios.
import { urlPublica } from "@/lib/url";

export const PORCENTAJE_RECOMIENDA = 40; // de un pago, por cada local que se suma y paga
export const PORCENTAJE_NUEVO = 10;      // del primer pago del local recomendado
export const PORCENTAJE_EMUNA = 10;      // servicios de EMUNÁ (sitio web, publicidad, branding, redes) para locales de Mesa Match

export interface MiRecomendacion {
  codigo: string;
  recomendado_por: string | null;
  puede_cargar_codigo: boolean;
  recomendados: { nombre: string; desde: string; paga: boolean }[];
}

export interface PremioAdmin {
  id: string; tipo: "recomendo" | "nuevo"; porcentaje: number; estado: "pendiente" | "aplicado" | "descartado";
  beneficiario: string; beneficiario_paga: boolean; referido: string;
  monto_devuelto: number | null; creado_at: string; resuelto_at: string | null;
}
export interface RecomendacionAdmin {
  nuevo_id: string; nuevo: string; nuevo_paga: boolean; desde: string; recomendo_id: string; recomendo: string;
}

export const enlaceRecomendacion = (codigo: string) => `${urlPublica()}/registro?ref=${encodeURIComponent(codigo)}`;

export const textoRecomendacion = (local: string, codigo: string) =>
  `Hola! En ${local} usamos Mesa Match para tomar pedidos en mesa y manejar el local. ` +
  `Si te registrás con mi código ${codigo} tenés ${PORCENTAJE_NUEVO}% off en tu primer mes: ${enlaceRecomendacion(codigo)}`;
