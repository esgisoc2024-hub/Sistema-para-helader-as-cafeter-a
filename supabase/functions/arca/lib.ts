// Piezas de la conexión con ARCA (ex AFIP), sin dependencias de Supabase para poder probarlas solas.
// WSAA: autenticación con el certificado del local (CMS firmado). WSFEv1: factura electrónica (CAE).
import forge from "npm:node-forge@1.4.4";

export type Ambiente = "prueba" | "produccion";
export const URLS: Record<Ambiente, { wsaa: string; wsfe: string }> = {
  prueba: { wsaa: "https://wsaahomo.afip.gov.ar/ws/services/LoginCms", wsfe: "https://wswhomo.afip.gov.ar/wsfev1/service.asmx" },
  produccion: { wsaa: "https://wsaa.afip.gov.ar/ws/services/LoginCms", wsfe: "https://servicios1.afip.gov.ar/wsfev1/service.asmx" },
};

// Tipos de comprobante de ARCA.
export const FACTURA = { A: 1, B: 6, C: 11 } as const;
export const NOTA_CREDITO: Record<number, number> = { 1: 3, 6: 8, 11: 13 };
// Condición frente al IVA del receptor (RG 5616).
export const COND = { RI: 1, EXENTO: 4, FINAL: 5, MONOTRIBUTO: 6 } as const;
// Desde este monto, una factura a consumidor final tiene que identificar al comprador (RG 5893).
export const TOPE_SIN_IDENTIFICAR = 10_000_000;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const desesc = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
/** Primer valor de una etiqueta (ignora prefijos de namespace). */
export function tag(xml: string, nombre: string): string | null {
  const m = xml.match(new RegExp(`<(?:\\w+:)?${nombre}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${nombre}>`));
  return m ? m[1].trim() : null;
}
export function todos(xml: string, nombre: string): string[] {
  const re = new RegExp(`<(?:\\w+:)?${nombre}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${nombre}>`, "g");
  return [...xml.matchAll(re)].map((m) => m[1].trim());
}

// ───────── Clave y pedido de certificado (CSR) ─────────
export function generarClaveYCsr(d: { cuit: string; razonSocial: string; alias: string }) {
  const claves = forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 });
  const csr = forge.pki.createCertificationRequest();
  csr.publicKey = claves.publicKey;
  csr.setSubject([
    { shortName: "C", value: "AR" },
    { shortName: "O", value: d.razonSocial.slice(0, 60) },
    { shortName: "CN", value: d.alias },
    { name: "serialNumber", value: `CUIT ${d.cuit}` },
  ]);
  csr.sign(claves.privateKey, forge.md.sha256.create());
  return { clave: forge.pki.privateKeyToPem(claves.privateKey), csr: forge.pki.certificationRequestToPem(csr) };
}

/** Revisa que el certificado que bajó de ARCA sea del CUIT y corresponda a la clave guardada. */
export function revisarCertificado(certPem: string, clavePem: string, cuit: string) {
  let cert: forge.pki.Certificate;
  try { cert = forge.pki.certificateFromPem(certPem.trim()); } catch { return { ok: false as const, error: "certificado_invalido" }; }
  const clave = forge.pki.privateKeyFromPem(clavePem) as forge.pki.rsa.PrivateKey;
  const pub = cert.publicKey as forge.pki.rsa.PublicKey;
  if (pub.n.compareTo(clave.n) !== 0) return { ok: false as const, error: "certificado_otra_clave" };
  const serie = cert.subject.getField({ name: "serialNumber" })?.value ?? "";
  if (!String(serie).includes(cuit)) return { ok: false as const, error: "certificado_otro_cuit" };
  if (cert.validity.notAfter.getTime() < Date.now()) return { ok: false as const, error: "certificado_vencido" };
  return { ok: true as const, vence: cert.validity.notAfter.toISOString(), pem: forge.pki.certificateToPem(cert) };
}

// ───────── WSAA ─────────
const isoAR = (d: Date) => new Date(d.getTime() - 3 * 3600_000).toISOString().slice(0, 19) + "-03:00";
export function traXml(servicio = "wsfe", ahora = new Date()) {
  return `<?xml version="1.0" encoding="UTF-8"?><loginTicketRequest version="1.0"><header>` +
    `<uniqueId>${Math.floor(ahora.getTime() / 1000)}</uniqueId>` +
    `<generationTime>${isoAR(new Date(ahora.getTime() - 10 * 60_000))}</generationTime>` +
    `<expirationTime>${isoAR(new Date(ahora.getTime() + 10 * 60_000))}</expirationTime>` +
    `</header><service>${servicio}</service></loginTicketRequest>`;
}
/** Firma el TRA (CMS / PKCS#7 con el contenido adentro) y lo devuelve en base64. */
export function firmarTra(tra: string, certPem: string, clavePem: string) {
  const cert = forge.pki.certificateFromPem(certPem);
  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(tra, "utf8");
  p7.addCertificate(cert);
  p7.addSigner({
    key: forge.pki.privateKeyFromPem(clavePem), certificate: cert, digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      { type: forge.pki.oids.signingTime, value: new Date() as unknown as string },
    ],
  });
  p7.sign();
  return forge.util.encode64(forge.asn1.toDer(p7.toAsn1()).getBytes());
}
export const loginCmsXml = (cms: string) =>
  `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:wsaa="http://wsaa.view.sua.dvadac.desein.afip.gov">` +
  `<soapenv:Header/><soapenv:Body><wsaa:loginCms><wsaa:in0>${cms}</wsaa:in0></wsaa:loginCms></soapenv:Body></soapenv:Envelope>`;

export function leerLogin(respuesta: string) {
  const ret = tag(respuesta, "loginCmsReturn");
  if (!ret) {
    const falla = tag(respuesta, "faultstring") ?? "Respuesta desconocida de ARCA";
    return { ok: false as const, error: desesc(falla) };
  }
  const ta = desesc(ret);
  const token = tag(ta, "token"), sign = tag(ta, "sign"), vence = tag(ta, "expirationTime");
  if (!token || !sign || !vence) return { ok: false as const, error: "Respuesta de ARCA sin token" };
  return { ok: true as const, token, sign, vence };
}

// ───────── WSFEv1 ─────────
export interface Auth { token: string; sign: string; cuit: string }
const sobre = (metodo: string, cuerpo: string) =>
  `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ar="http://ar.gov.afip.dif.FEV1/"><soap:Body>` +
  `<ar:${metodo}>${cuerpo}</ar:${metodo}></soap:Body></soap:Envelope>`;
const authXml = (a: Auth) => `<ar:Auth><ar:Token>${esc(a.token)}</ar:Token><ar:Sign>${esc(a.sign)}</ar:Sign><ar:Cuit>${a.cuit}</ar:Cuit></ar:Auth>`;
export const accionWsfe = (metodo: string) => `http://ar.gov.afip.dif.FEV1/${metodo}`;

export const ultimoXml = (a: Auth, pv: number, tipo: number) =>
  sobre("FECompUltimoAutorizado", `${authXml(a)}<ar:PtoVta>${pv}</ar:PtoVta><ar:CbteTipo>${tipo}</ar:CbteTipo>`);

const plata = (n: number) => (Math.round(n * 100) / 100).toFixed(2);
/** Neto e IVA de un total con IVA incluido (21%, el general para gastronomía). Factura C: no discrimina IVA. */
export function importes(total: number, tipo: number) {
  const discrimina = tipo === 1 || tipo === 6 || tipo === 3 || tipo === 8;
  if (!discrimina) return { neto: Math.round(total * 100) / 100, iva: 0 };
  const neto = Math.round((total / 1.21) * 100) / 100;
  return { neto, iva: Math.round((total - neto) * 100) / 100 };
}

export interface Comprobante {
  pv: number; tipo: number; numero: number; fecha: string /* AAAAMMDD */; total: number;
  docTipo: number; docNro: string; condicionReceptor: number;
  asociado?: { tipo: number; pv: number; numero: number; cuit: string; fecha: string };
}
export function caeXml(a: Auth, c: Comprobante) {
  const { neto, iva } = importes(c.total, c.tipo);
  const asoc = c.asociado
    ? `<ar:CbtesAsoc><ar:CbteAsoc><ar:Tipo>${c.asociado.tipo}</ar:Tipo><ar:PtoVta>${c.asociado.pv}</ar:PtoVta><ar:Nro>${c.asociado.numero}</ar:Nro>` +
      `<ar:Cuit>${c.asociado.cuit}</ar:Cuit><ar:CbteFch>${c.asociado.fecha}</ar:CbteFch></ar:CbteAsoc></ar:CbtesAsoc>`
    : "";
  const alic = iva > 0 ? `<ar:Iva><ar:AlicIva><ar:Id>5</ar:Id><ar:BaseImp>${plata(neto)}</ar:BaseImp><ar:Importe>${plata(iva)}</ar:Importe></ar:AlicIva></ar:Iva>` : "";
  return sobre("FECAESolicitar", `${authXml(a)}<ar:FeCAEReq><ar:FeCabReq><ar:CantReg>1</ar:CantReg><ar:PtoVta>${c.pv}</ar:PtoVta>` +
    `<ar:CbteTipo>${c.tipo}</ar:CbteTipo></ar:FeCabReq><ar:FeDetReq><ar:FECAEDetRequest>` +
    `<ar:Concepto>1</ar:Concepto><ar:DocTipo>${c.docTipo}</ar:DocTipo><ar:DocNro>${c.docNro}</ar:DocNro>` +
    `<ar:CbteDesde>${c.numero}</ar:CbteDesde><ar:CbteHasta>${c.numero}</ar:CbteHasta><ar:CbteFch>${c.fecha}</ar:CbteFch>` +
    `<ar:ImpTotal>${plata(c.total)}</ar:ImpTotal><ar:ImpTotConc>0.00</ar:ImpTotConc><ar:ImpNeto>${plata(neto)}</ar:ImpNeto>` +
    `<ar:ImpOpEx>0.00</ar:ImpOpEx><ar:ImpTrib>0.00</ar:ImpTrib><ar:ImpIVA>${plata(iva)}</ar:ImpIVA>` +
    `<ar:MonId>PES</ar:MonId><ar:MonCotiz>1</ar:MonCotiz><ar:CondicionIVAReceptorId>${c.condicionReceptor}</ar:CondicionIVAReceptorId>` +
    `${asoc}${alic}</ar:FECAEDetRequest></ar:FeDetReq></ar:FeCAEReq>`);
}

/** Errores y observaciones que devuelve ARCA, como texto. */
function mensajes(xml: string, grupo: string, item: string) {
  const bloque = tag(xml, grupo);
  if (!bloque) return [];
  return todos(bloque, item).map((e) => `${tag(e, "Code") ?? ""} ${desesc(tag(e, "Msg") ?? "")}`.trim());
}
export function leerUltimo(xml: string) {
  const n = tag(xml, "CbteNro");
  const errores = mensajes(xml, "Errors", "Err");
  if (n === null || errores.length) return { ok: false as const, error: errores.join(" · ") || "Respuesta desconocida de ARCA" };
  return { ok: true as const, numero: Number(n) };
}
export function leerCae(xml: string) {
  const det = tag(xml, "FECAEDetResponse") ?? "";
  const resultado = tag(det, "Resultado") ?? tag(xml, "Resultado");
  const errores = [...mensajes(xml, "Errors", "Err"), ...mensajes(det, "Observaciones", "Obs")];
  const cae = tag(det, "CAE");
  if (resultado !== "A" || !cae) return { ok: false as const, error: errores.join(" · ") || "ARCA rechazó la factura", errores };
  const v = tag(det, "CAEFchVto") ?? "";
  return { ok: true as const, cae, vence: `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`, observaciones: errores };
}

/** Fecha de hoy en Argentina como AAAAMMDD. */
export const fechaHoyAR = (ahora = new Date()) => isoAR(ahora).slice(0, 10).replace(/-/g, "");

/** Qué comprobante corresponde según el local y el cliente. */
export function tipoFactura(condicionLocal: "monotributo" | "responsable_inscripto", condicionReceptor: number) {
  if (condicionLocal === "monotributo") return FACTURA.C;
  return condicionReceptor === COND.RI || condicionReceptor === COND.MONOTRIBUTO ? FACTURA.A : FACTURA.B;
}
