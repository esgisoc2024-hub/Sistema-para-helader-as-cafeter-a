// Datos para que los dueños le paguen el plan a Mesa Match a mano (alias/CVU de Mercado Pago o transferencia).
// Los carga la administradora en /admin → Cobros; el dueño los ve en "Mi plan".
export interface DatosCobro {
  mp_alias: string; mp_cvu: string; mp_titular: string;
  banco_nombre: string; banco_titular: string; banco_cuit: string; banco_cbu: string; banco_alias: string;
  comprobante_whatsapp: string; nota: string;
}

export const COBRO_VACIO: DatosCobro = {
  mp_alias: "", mp_cvu: "", mp_titular: "", banco_nombre: "", banco_titular: "", banco_cuit: "", banco_cbu: "", banco_alias: "",
  comprobante_whatsapp: "", nota: "",
};

export const hayMp = (d: DatosCobro) => !!(d.mp_alias || d.mp_cvu);
export const hayBanco = (d: DatosCobro) => !!(d.banco_cbu || d.banco_alias);

/** CUIT con guiones: 27-12345678-9 */
export const cuitLindo = (c: string) => (c.length === 11 ? `${c.slice(0, 2)}-${c.slice(2, 10)}-${c.slice(10)}` : c);
