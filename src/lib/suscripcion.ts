// Prueba gratis, gracia y suscripción del local (ver la migración 20261126000015_prueba_y_suscripcion.sql).
export type Situacion = "prueba" | "gracia" | "vencida" | "activo" | "suspendido";
export type Plan = "inicial" | "basico" | "premium";
// Orden en que se muestran los planes (del más chico al más completo).
export const PLANES_ORDEN: Plan[] = ["inicial", "basico", "premium"];

export interface MiSuscripcion {
  situacion: Situacion;
  plan: Plan; plan_solicitado: Plan | null; plan_vigente: Plan;
  prueba_hasta: string | null; dias_restantes: number | null; gracia_hasta: string | null; pagado_hasta: string | null;
  mp_estado: string | null; mp_plan: Plan | null;
  dias_prueba: number; dias_gracia: number;
  precios: Record<Plan, number>;
}

// Precios por defecto (los reales salen de la base: config_publica / mi_suscripcion).
export const PRECIOS_BASE: Record<Plan, number> = { inicial: 39900, basico: 69900, premium: 109900 };
export const DIAS_PRUEBA_BASE = 14;

// Nombres que ve la gente (en la base los planes siguen siendo "inicial", "basico" y "premium").
export const NOMBRE_PLAN: Record<Plan, string> = { inicial: "Mesa", basico: "Mesa Match", premium: "Mesa Match PRO" };

export const fechaLarga = (iso: string | null) =>
  iso ? new Date(iso + "T12:00:00").toLocaleDateString("es-AR", { day: "numeric", month: "long" }) : "";

export const diasTexto = (n: number) => (n === 1 ? "1 día" : `${n} días`);

export const INCLUYE: Record<Plan, { para: string; items: string[] }> = {
  inicial: { para: "Para locales al paso y de mostrador", items: [
    "Mostrador: ticket, dos medios de pago, descuentos y cupones", "Para llevar y delivery", "Comandas con campanita y comandera",
    "Carta QR con tu marca, para mirar", "Carga de la carta en bloque desde Excel", "Factura electrónica con ARCA", "Reportes de ventas"] },
  basico: { para: "Para locales con mesas", items: [
    `Todo lo del plan ${NOMBRE_PLAN.inicial}`, "Mesas y plano del salón por sectores", "Pedido desde la mesa con el QR",
    "Llamado al mozo con aviso en la barra"] },
  premium: { para: "Para saber si ganás plata y que vuelvan", items: [
    `Todo lo del plan ${NOMBRE_PLAN.basico}`, "Caja y libro diario", "Proveedores, gastos y cuentas por pagar", "Empleados y sueldos con comisiones",
    "Costo, margen y resultado del mes", "Reservas con turnos y WhatsApp", "Club del local para tus clientes"] },
};
