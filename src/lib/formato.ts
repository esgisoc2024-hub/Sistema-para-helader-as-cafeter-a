const pesos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
export const precio = (n: number) => pesos.format(Number(n));

export function minutosDesde(iso: string, ahora = Date.now()) {
  return Math.max(0, Math.floor((ahora - new Date(iso).getTime()) / 60000));
}

export const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });

// Traduce los errores de las funciones SQL a mensajes para el cliente.
export function mensajeError(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e);
  if (m.startsWith("sin_stock:")) return `Se acaba de agotar: ${m.split(":")[1]}. Sacalo del pedido.`;
  if (m.startsWith("opciones_invalidas:")) return `Revisá lo elegido en “${m.split(":")[1]}”.`;
  if (m.includes("opcion_sin_stock")) return "Una de las opciones se acaba de agotar. Elegí otra.";
  if (m.includes("demasiados_pedidos")) return "Hiciste muchos pedidos seguidos. Esperá un momento.";
  if (m.includes("local_suspendido")) return "El local no está tomando pedidos por acá en este momento. Pedile al personal.";
  if (m.includes("caja_ya_abierta")) return "Ya hay una caja abierta. Cerrala antes de abrir otra.";
  if (m.includes("sin_caja_abierta")) return "No hay ninguna caja abierta.";
  if (m.includes("no_se_puede_borrar")) return "Ese movimiento es de una caja ya cerrada y no se puede borrar.";
  if (m.includes("pago_mayor_al_saldo")) return "El pago es mayor a lo que falta pagar.";
  if (m.includes("violates foreign key constraint") && m.includes("gasto")) return "Ese gasto tiene pagos: anulá los pagos antes de borrarlo.";
  if (m.includes("falta_cliente")) return "Elegí o escribí a quién se le fía.";
  if (m.includes("fiado_solo_premium")) return "El fiado está disponible en el plan Mesa Match PRO.";
  if (m.includes("cobro_mayor_a_la_deuda")) return "Es más de lo que debe ese cliente.";
  if (m.includes("cliente_invalido")) return "Ese cliente no existe.";
  if (m.includes("mesas_negocio_id_numero_key")) return "Ya hay una mesa con ese número. Elegí otro.";
  if (m.includes("sector_invalido")) return "Ese sector no es de este local.";
  if (m.includes("violates foreign key constraint") && m.includes("deud")) return "Tiene cobros registrados: anulá los cobros antes de borrarlo.";
  if (m.includes("ya_liquidado")) return "Ese mes ya está liquidado para este empleado.";
  if (m.includes("sueldo_con_pagos")) return "Ese sueldo ya tiene pagos: anulá los pagos en Cuentas por pagar antes.";
  if (m.includes("total_negativo")) return "Los descuentos superan el sueldo del mes.";
  if (m.includes("empleados_check") || m.includes("comision_valor")) return "El porcentaje de comisión no puede ser mayor a 100.";
  if (m.includes("pedido_vacio")) return "Agregá al menos un producto.";
  if (m.includes("medio_invalido")) return "Elegí cómo paga: efectivo, QR, tarjeta o transferencia.";
  if (m.includes("caja_cerrada")) return "La caja está cerrada. Abrila para seguir vendiendo.";
  if (m.startsWith("pagos_no_suman")) return "Lo que paga no da justo el total. Revisá los montos.";
  if (m.includes("medio_repetido")) return "Elegí dos medios de pago distintos.";
  if (m.includes("pagos_invalidos") || m.includes("monto_invalido")) return "Revisá los montos del pago.";
  if (m.includes("faltan_datos_delivery")) return "Para el delivery completá nombre, WhatsApp y dirección.";
  if (m.includes("descuento_invalido")) return "El descuento no puede ser mayor al total.";
  if (m.includes("cupon_vencido")) return "Ese cupón ya venció.";
  if (m.includes("tarjeta_incompleta")) return "A esa tarjeta del Club todavía le faltan sellos.";
  if (m.includes("cupon_invalido")) return "Ese cupón no existe o el Club no está activo.";
  if (m.includes("Could not find the function") && m.includes("cobrar_mostrador")) return "Falta activar la actualización del mostrador. Avisale al soporte de Mesa Match.";
  if (m.includes("mesa_invalida")) return "Este QR no corresponde a una mesa activa.";
  if (m.includes("codigo_invalido")) return "El código del equipo no existe. Pedíselo al dueño.";
  if (m.includes("demasiados_intentos")) return "Probaste demasiados códigos seguidos. Esperá unos 15 minutos y pedile el código correcto al dueño.";
  if (m.includes("ya_tiene_negocio")) return "Tu usuario ya pertenece a un negocio.";
  if (m.includes("club_no_disponible")) return "El club de este local no está disponible en este momento.";
  if (m.includes("falta_contacto")) return "Dejanos tu WhatsApp o tu email.";
  if (m.includes("telefono_invalido")) return "Revisá el WhatsApp: escribilo con característica, solo números.";
  if (m.includes("email_invalido")) return "Revisá el email.";
  if (m.includes("falta_nombre")) return "Escribí tu nombre.";
  if (m.includes("club_config") || m.includes("promo_codigo")) return "Revisá los datos del club: el código va de 3 a 20 letras o números y ningún texto puede quedar vacío.";
  if (m.includes("importar_fila_invalida")) return "Hay una fila con datos inválidos (nombre, categoría o precio). Revisala.";
  if (m.includes("importar_vacio")) return "No hay productos para cargar.";
  if (m.includes("importar_demasiadas")) return "Se pueden cargar hasta 500 productos por vez.";
  if (m.includes("ajuste_invalido")) return "Revisá el cambio de precios: porcentaje entre -50 y 300 y un redondeo válido.";
  if (m.includes("codigo_recomendacion_invalido")) return "Ese código de recomendación no existe. Revisalo.";
  if (m.includes("codigo_recomendacion_propio")) return "Ese es el código de tu propio local.";
  if (m.includes("ya_tiene_recomendacion")) return "Tu local ya tiene cargado quién lo recomendó.";
  if (m.includes("recomendacion_fuera_de_plazo")) return "El código se puede cargar solo en el primer mes y antes del primer pago.";
  if (m.includes("premio_sin_cobro")) return "Ese local todavía no tiene un pago aprobado en Mercado Pago para descontar.";
  if (m.includes("premio_sin_suscripcion")) return "Ese local no paga con débito automático de Mercado Pago: hacé el descuento a mano.";
  if (m.includes("premio_invalido")) return "Ese premio ya se aplicó o se descartó.";
  if (m.includes("sin_permiso")) return "No tenés permiso para hacer esto.";
  if (m.includes("Invalid login credentials")) return "Email o contraseña incorrectos.";
  if (m.includes("User already registered")) return "Ese email ya tiene cuenta. Ingresá.";
  return "Algo salió mal. Probá de nuevo.";
}

// "Chocolate · Frutilla · Leche: De almendras" — los sabores van solos, el resto con el nombre del grupo.
export function textoOpciones(ops: { grupo: string; nombre: string }[]) {
  return ops.map((o) => (o.grupo === "Sabores" ? o.nombre : `${o.grupo}: ${o.nombre}`)).join(" · ");
}

export const ETIQUETA_ESTADO: Record<string, string> = {
  nuevo: "Recibido", preparando: "Preparando", listo: "Listo", entregado: "Entregado", cancelado: "Cancelado",
};

/** "11 dic" */
export const fechaCorta = (iso: string) =>
  new Date(iso).toLocaleDateString("es-AR", { day: "numeric", month: "short", timeZone: "America/Argentina/Buenos_Aires" });
