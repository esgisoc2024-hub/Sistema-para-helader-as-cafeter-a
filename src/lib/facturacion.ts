// Factura electrónica con ARCA: tipos, textos, QR oficial y la factura para imprimir o mandar por WhatsApp.
import QRCode from "qrcode";
import { imprimirHtml, leerAjustes, type AjustesComandera } from "@/lib/comandera";
import { precio } from "@/lib/formato";
import { supabase } from "@/lib/supabase";

export type Condicion = "monotributo" | "responsable_inscripto";
export type AmbienteArca = "prueba" | "produccion";

export interface FiscalConfig {
  negocio_id: string; cuit: string; razon_social: string; condicion: Condicion; punto_venta: number;
  domicilio: string | null; iibb: string | null; inicio_actividades: string | null; ambiente: AmbienteArca;
  csr: string | null; certificado: string | null; certificado_vence: string | null; conectado_at: string | null;
}

export interface Factura {
  id: string; negocio_id: string; cuenta_id: string | null; ambiente: AmbienteArca; tipo: number; punto_venta: number; numero: number;
  fecha: string; total: number; neto: number; iva: number; doc_tipo: number; doc_nro: string; receptor_nombre: string | null;
  receptor_condicion: number; cae: string; cae_vence: string; asociada_id: string | null; creado_at: string;
}

export const CONDICIONES: { id: Condicion; texto: string }[] = [
  { id: "monotributo", texto: "Monotributo" },
  { id: "responsable_inscripto", texto: "Responsable inscripto" },
];
/** Condición frente al IVA del cliente, cuando da su CUIT. */
export const CONDICIONES_CLIENTE = [
  { id: 1, texto: "Responsable inscripto" },
  { id: 6, texto: "Monotributo" },
  { id: 4, texto: "Exento" },
  { id: 5, texto: "Consumidor final" },
];

const TIPOS: Record<number, { nombre: string; letra: string; nc: boolean }> = {
  1: { nombre: "Factura", letra: "A", nc: false }, 6: { nombre: "Factura", letra: "B", nc: false }, 11: { nombre: "Factura", letra: "C", nc: false },
  3: { nombre: "Nota de crédito", letra: "A", nc: true }, 8: { nombre: "Nota de crédito", letra: "B", nc: true }, 13: { nombre: "Nota de crédito", letra: "C", nc: true },
};
export const nombreTipo = (tipo: number) => `${TIPOS[tipo]?.nombre ?? "Comprobante"} ${TIPOS[tipo]?.letra ?? ""}`.trim();
export const letraTipo = (tipo: number) => TIPOS[tipo]?.letra ?? "";
export const esNotaCredito = (tipo: number) => !!TIPOS[tipo]?.nc;
export const numeroComprobante = (pv: number, n: number) => `${String(pv).padStart(5, "0")}-${String(n).padStart(8, "0")}`;
export const cuitConGuiones = (c: string) => (c.length === 11 ? `${c.slice(0, 2)}-${c.slice(2, 10)}-${c.slice(10)}` : c);
const fechaAR = (iso: string) => { const [a, m, d] = iso.slice(0, 10).split("-"); return `${d}/${m}/${a}`; };

/** ¿Está todo listo para facturar? */
export const listoParaFacturar = (f: FiscalConfig | null) => !!f?.certificado;

/** Link del QR obligatorio de ARCA (RG 4892). */
export function urlQrArca(f: Factura, cuit: string) {
  const datos = {
    ver: 1, fecha: f.fecha.slice(0, 10), cuit: Number(cuit), ptoVta: f.punto_venta, tipoCmp: f.tipo, nroCmp: Number(f.numero),
    importe: Number(f.total), moneda: "PES", ctz: 1, tipoDocRec: f.doc_tipo, nroDocRec: Number(f.doc_nro) || 0, tipoCodAut: "E", codAut: Number(f.cae),
  };
  const b64 = typeof window === "undefined" ? Buffer.from(JSON.stringify(datos)).toString("base64") : btoa(JSON.stringify(datos));
  return `https://www.afip.gob.ar/fe/qr/?p=${b64}`;
}

const TEXTO_DOC: Record<number, string> = { 80: "CUIT", 96: "DNI" };
const COND_CLIENTE: Record<number, string> = { 1: "IVA Responsable inscripto", 4: "IVA Exento", 5: "Consumidor final", 6: "Responsable Monotributo" };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Factura para la comandera (58 u 80 mm), con los datos y el QR que pide ARCA. */
export async function htmlFactura(f: Factura, fiscal: FiscalConfig, local: { nombre: string }, a: AjustesComandera) {
  const util = a.ancho === 58 ? 48 : 72;
  const base = (a.ancho === 58 ? 11 : 13) + (a.letraGrande ? 2 : 0);
  const qr = await QRCode.toDataURL(urlQrArca(f, fiscal.cuit), { margin: 0, width: 240 });
  const fila = (izq: string, der: string, clase = "") => `<div class="fila ${clase}"><span>${izq}</span><span>${der}</span></div>`;
  const discrimina = f.tipo === 1 || f.tipo === 3; // A: IVA discriminado. B: IVA contenido (Ley 27.743). C: sin IVA.
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${nombreTipo(f.tipo)} ${numeroComprobante(f.punto_venta, f.numero)}</title><style>
    @page { size: ${a.ancho}mm auto; margin: 0; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #fff; color: #000; }
    body { width: ${util}mm; margin: 0 auto; padding: 3mm 0 6mm; font: ${base}px/1.3 "Courier New", ui-monospace, monospace; }
    .centro { text-align: center; } .chico { font-size: .85em; } .negrita { font-weight: 700; }
    .local { font-weight: 700; font-size: 1.15em; text-transform: uppercase; }
    .letra { display: inline-block; border: 2px solid #000; padding: 0 2mm; font-size: 1.6em; font-weight: 900; margin: 1mm 0; }
    hr { border: 0; border-top: 1px dashed #000; margin: 2mm 0; }
    .fila { display: flex; justify-content: space-between; gap: 2mm; } .fila span:last-child { white-space: nowrap; }
    .total { font-size: 1.3em; font-weight: 900; }
    .prueba { border: 2px solid #000; padding: 1mm; margin: 2mm 0; font-weight: 900; }
    img { display: block; margin: 2mm auto 0; width: ${a.ancho === 58 ? 30 : 36}mm; height: auto; }
  </style></head><body>
    ${f.ambiente === "prueba" ? `<div class="centro prueba">PRUEBA · SIN VALIDEZ FISCAL</div>` : ""}
    <div class="centro local">${esc(fiscal.razon_social)}</div>
    ${fiscal.razon_social.trim().toLowerCase() !== local.nombre.trim().toLowerCase() ? `<div class="centro chico">${esc(local.nombre)}</div>` : ""}
    ${fiscal.domicilio ? `<div class="centro chico">${esc(fiscal.domicilio)}</div>` : ""}
    <div class="centro chico">CUIT ${cuitConGuiones(fiscal.cuit)} · ${fiscal.condicion === "monotributo" ? "Responsable Monotributo" : "IVA Responsable inscripto"}</div>
    ${fiscal.iibb ? `<div class="centro chico">IIBB ${esc(fiscal.iibb)}</div>` : ""}
    ${fiscal.inicio_actividades ? `<div class="centro chico">Inicio de actividades ${fechaAR(fiscal.inicio_actividades)}</div>` : ""}
    <hr>
    <div class="centro"><span class="letra">${letraTipo(f.tipo)}</span></div>
    <div class="centro negrita">${nombreTipo(f.tipo).toUpperCase()}</div>
    <div class="centro">N° ${numeroComprobante(f.punto_venta, f.numero)}</div>
    <div class="centro chico">Fecha ${fechaAR(f.fecha)}</div>
    <hr>
    <div class="chico">${f.doc_tipo === 99 ? "Consumidor final" : `${TEXTO_DOC[f.doc_tipo] ?? "Doc."} ${f.doc_tipo === 80 ? cuitConGuiones(f.doc_nro) : f.doc_nro}`}</div>
    ${f.receptor_nombre ? `<div class="chico">${esc(f.receptor_nombre)}</div>` : ""}
    ${f.doc_tipo !== 99 ? `<div class="chico">${COND_CLIENTE[f.receptor_condicion] ?? ""}</div>` : ""}
    <hr>
    ${fila("Consumo", precio(discrimina ? f.neto : f.total))}
    ${discrimina ? fila("IVA 21%", precio(f.iva)) : ""}
    ${fila("TOTAL", precio(f.total), "total")}
    ${(f.tipo === 6 || f.tipo === 8) ? `<div class="chico">Régimen de Transparencia Fiscal al Consumidor (Ley 27.743)</div>${fila("IVA contenido", precio(f.iva), "chico")}` : ""}
    <hr>
    <div class="chico">CAE ${f.cae}</div>
    <div class="chico">Vencimiento CAE ${fechaAR(f.cae_vence)}</div>
    <img src="${qr}" alt="QR ARCA">
    <div class="centro chico">Comprobante autorizado por ARCA</div>
  </body></html>`;
}

export async function imprimirFactura(f: Factura, fiscal: FiscalConfig, local: { nombre: string }) {
  imprimirHtml(await htmlFactura(f, fiscal, local, leerAjustes()));
}

/** La factura en texto para WhatsApp, con el link del QR de ARCA para verificarla. */
export function textoFactura(f: Factura, fiscal: FiscalConfig) {
  return [
    `*${fiscal.razon_social}* · CUIT ${cuitConGuiones(fiscal.cuit)}`,
    `${nombreTipo(f.tipo)} N° ${numeroComprobante(f.punto_venta, f.numero)} · ${fechaAR(f.fecha)}`,
    `*Total: ${precio(f.total)}*`,
    `CAE ${f.cae} (vence ${fechaAR(f.cae_vence)})`,
    f.ambiente === "prueba" ? "PRUEBA · SIN VALIDEZ FISCAL" : "",
    `Verificala en ARCA: ${urlQrArca(f, fiscal.cuit)}`,
  ].filter(Boolean).join("\n");
}

/** Errores de la función "arca" en palabras simples. */
const ERRORES: Record<string, string> = {
  sin_permiso: "Solo el dueño puede hacer esto.",
  sin_facturacion: "La facturación no está disponible: revisá el estado de tu plan.",
  faltan_datos_fiscales: "Primero cargá los datos fiscales del local.",
  falta_certificado: "Falta subir el certificado de ARCA.",
  falta_pedido_certificado: "Primero generá el pedido de certificado.",
  certificado_invalido: "Ese archivo no es un certificado. Subí el .crt que bajaste de ARCA.",
  certificado_otra_clave: "Ese certificado es de otro pedido. Subí el que generaste con el último pedido de Mesa Match.",
  certificado_otro_cuit: "Ese certificado es de otro CUIT.",
  certificado_vencido: "Ese certificado está vencido. Generá un pedido nuevo.",
  cuenta_invalida: "No encontramos esa venta.",
  cuenta_sin_cobro: "Esa venta no tiene cobros para facturar.",
  cuit_invalido: "El CUIT no es válido. Revisá los 11 números.",
  dni_invalido: "El DNI tiene que tener 7 u 8 números.",
  falta_documento: "Desde $10.000.000 la factura tiene que llevar DNI o CUIT del cliente.",
  factura_invalida: "No encontramos esa factura.",
  factura_otro_ambiente: "Esa factura es de otro ambiente (prueba o real).",
  ya_anulada: "Esa factura ya tiene nota de crédito.",
  factura_no_guardada: "ARCA autorizó el comprobante pero no se pudo guardar. Escribinos antes de volver a facturar.",
  error_interno: "Algo falló. Probá de nuevo en un rato.",
};
export const mensajeArca = (e: string) => ERRORES[e] ?? `ARCA respondió: ${e}`;

/** Llama a la función "arca" y devuelve los datos o un mensaje de error entendible. */
export async function llamarArca<T = Record<string, unknown>>(cuerpo: Record<string, unknown>): Promise<{ data?: T; error?: string }> {
  const { data, error } = await supabase().functions.invoke("arca", { body: cuerpo });
  if (error) {
    let codigo = "error_interno";
    try {
      const ctx = (error as { context?: Response }).context;
      const j = ctx ? await ctx.json() : null;
      if (j?.error) codigo = j.error;
    } catch { /* sin cuerpo */ }
    return { error: mensajeArca(codigo) };
  }
  if ((data as { error?: string })?.error) return { error: mensajeArca((data as { error: string }).error) };
  return { data: data as T };
}
