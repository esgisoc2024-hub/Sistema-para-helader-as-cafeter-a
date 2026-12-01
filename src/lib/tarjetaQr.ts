import QRCode from "qrcode";

/* Tarjetas de QR para poner en las mesas: nombre del local, número de mesa y el QR de la carta.
 * Se dibujan en un canvas para poder bajarlas como imagen (PNG) o juntarlas en un PDF listo para imprimir.
 * Sirve igual para todos los rubros: el texto no habla de helados ni de café. */

const ANCHO = 1200;
const ALTO = 1600; // proporción 3:4, la misma que la tarjeta del PDF (90 × 120 mm)
const TINTA = "#2e1f1c";
const SUAVE = "#76645f";
const FRUTILLA = "#c8203f";
const BORDE = "#eee3e1";

export interface DatosTarjeta { local: string; numero: number; url: string }

async function fuentesListas() {
  try {
    await Promise.all([
      document.fonts.load('120px "Lilita One"'),
      document.fonts.load('800 40px "Nunito Variable"'),
    ]);
  } catch {}
}

/** Achica la letra hasta que el texto entra en el ancho disponible. */
function ajustar(ctx: CanvasRenderingContext2D, texto: string, fuente: (px: number) => string, px: number, max: number) {
  let t = px;
  ctx.font = fuente(t);
  while (ctx.measureText(texto).width > max && t > 24) { t -= 4; ctx.font = fuente(t); }
  return t;
}

function rectRedondo(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function dibujarTarjeta({ local, numero, url }: DatosTarjeta): Promise<HTMLCanvasElement> {
  await fuentesListas();
  const canvas = document.createElement("canvas");
  canvas.width = ANCHO; canvas.height = ALTO;
  const ctx = canvas.getContext("2d")!;

  // Fondo blanco y un marco suave.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, ANCHO, ALTO);
  ctx.strokeStyle = BORDE; ctx.lineWidth = 8;
  rectRedondo(ctx, 24, 24, ANCHO - 48, ALTO - 48, 56);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // Nombre del local.
  ctx.fillStyle = SUAVE;
  ajustar(ctx, local, (px) => `800 ${px}px "Nunito Variable", system-ui, sans-serif`, 64, ANCHO - 200);
  ctx.fillText(local, ANCHO / 2, 190);

  // Mesa N, bien grande.
  ctx.fillStyle = TINTA;
  const mesa = `Mesa ${numero}`;
  ajustar(ctx, mesa, (px) => `${px}px "Lilita One", "Nunito Variable", system-ui, sans-serif`, 190, ANCHO - 160);
  ctx.fillText(mesa, ANCHO / 2, 370);

  // QR.
  const lado = 820;
  const qr = document.createElement("canvas");
  await QRCode.toCanvas(qr, url, { margin: 0, width: lado, errorCorrectionLevel: "M", color: { dark: TINTA, light: "#ffffff" } });
  ctx.drawImage(qr, (ANCHO - lado) / 2, 450, lado, lado);

  // Llamado a la acción.
  ctx.fillStyle = FRUTILLA;
  ajustar(ctx, "Escaneá para ver la carta y pedir", (px) => `800 ${px}px "Nunito Variable", system-ui, sans-serif`, 60, ANCHO - 160);
  ctx.fillText("Escaneá para ver la carta y pedir", ANCHO / 2, 1390);

  ctx.fillStyle = SUAVE;
  ctx.font = `600 38px "Nunito Variable", system-ui, sans-serif`;
  ctx.fillText("Apuntá la cámara del celular al código", ANCHO / 2, 1460);

  return canvas;
}

function bajar(href: string, nombre: string) {
  const a = document.createElement("a");
  a.href = href; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
}

const archivo = (local: string) =>
  local.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "local";

/** Baja la tarjeta de una mesa como imagen PNG. */
export async function descargarPng(d: DatosTarjeta) {
  const canvas = await dibujarTarjeta(d);
  bajar(canvas.toDataURL("image/png"), `qr-${archivo(d.local)}-mesa-${d.numero}.png`);
}

/** Junta las tarjetas en un PDF A4: 4 por hoja (90 × 120 mm), con líneas de corte. */
export async function descargarPdf(tarjetas: DatosTarjeta[], local: string) {
  if (tarjetas.length === 0) return;
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const w = 90, h = 120;
  const x0 = (210 - w * 2) / 2, y0 = (297 - h * 2) / 2;
  for (let i = 0; i < tarjetas.length; i++) {
    const lugar = i % 4;
    if (i > 0 && lugar === 0) pdf.addPage();
    const x = x0 + (lugar % 2) * w;
    const y = y0 + Math.floor(lugar / 2) * h;
    const canvas = await dibujarTarjeta(tarjetas[i]);
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", x, y, w, h);
    // Línea de corte punteada alrededor de cada tarjeta.
    pdf.setDrawColor(190); pdf.setLineWidth(0.2); pdf.setLineDashPattern([1.5, 1.5], 0);
    pdf.rect(x, y, w, h);
  }
  const nombre = tarjetas.length === 1 ? `qr-${archivo(local)}-mesa-${tarjetas[0].numero}.pdf` : `qr-${archivo(local)}-mesas.pdf`;
  pdf.save(nombre);
}
