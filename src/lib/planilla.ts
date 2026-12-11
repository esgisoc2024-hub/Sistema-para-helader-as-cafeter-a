// Lectura de una lista de productos pegada desde Excel / Google Sheets o subida como CSV.
// Columnas: nombre, categoría, precio, descripción (opcional), costo (opcional).
// Si la primera fila tiene títulos se usan para ubicar las columnas; si no, se toma ese orden.

export interface FilaCarta {
  fila: number; nombre: string; categoria: string; precio: number | null; descripcion: string; costo: number | null; error?: string;
}

const CLAVES: Record<string, keyof Omit<FilaCarta, "fila" | "error">> = {
  nombre: "nombre", producto: "nombre", articulo: "nombre", item: "nombre",
  categoria: "categoria", rubro: "categoria", seccion: "categoria",
  precio: "precio", "precio de venta": "precio", "precio venta": "precio", venta: "precio",
  descripcion: "descripcion", detalle: "descripcion",
  costo: "costo", "precio de costo": "costo", compra: "costo",
};
const ORDEN: (keyof Omit<FilaCarta, "fila" | "error">)[] = ["nombre", "categoria", "precio", "descripcion", "costo"];

const normal = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

/** "$ 9.500,50" → 9500.5 · "9500" → 9500 · "2,5" → 2.5 · "" → null · "abc" → NaN */
export function leerNumero(texto: string): number | null {
  let s = texto.replace(/[$\s]/g, "").replace(/ars/i, "");
  if (!s) return null;
  const coma = s.lastIndexOf(","), punto = s.lastIndexOf(".");
  if (coma >= 0 && punto >= 0) {
    s = coma > punto ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (coma >= 0) {
    s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if (punto >= 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, "");
  }
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

/** Separa el texto en filas y celdas (tabulador, punto y coma o coma; respeta comillas). */
export function separar(texto: string): string[][] {
  const lineas = texto.replace(/\r\n?/g, "\n");
  const primera = lineas.split("\n").find((l) => l.trim()) ?? "";
  const sep = primera.includes("\t") ? "\t" : primera.split(";").length > primera.split(",").length ? ";" : ",";
  const filas: string[][] = [];
  let fila: string[] = [], celda = "", comillas = false;
  for (let i = 0; i < lineas.length; i++) {
    const c = lineas[i];
    if (comillas) {
      if (c === '"' && lineas[i + 1] === '"') { celda += '"'; i++; }
      else if (c === '"') comillas = false;
      else celda += c;
    } else if (c === '"' && celda === "") comillas = true;
    else if (c === sep) { fila.push(celda); celda = ""; }
    else if (c === "\n") { fila.push(celda); filas.push(fila); fila = []; celda = ""; }
    else celda += c;
  }
  fila.push(celda); filas.push(fila);
  return filas.map((f) => f.map((x) => x.trim())).filter((f) => f.some((x) => x));
}

export function leerPlanilla(texto: string): FilaCarta[] {
  const filas = separar(texto);
  if (!filas.length) return [];
  const titulos = filas[0].map((t) => CLAVES[normal(t)]);
  const conTitulos = titulos.filter(Boolean).length >= 2;
  const columnas = conTitulos ? titulos : ORDEN;
  const datos = conTitulos ? filas.slice(1) : filas;
  let ultimaCategoria = "";
  return datos.map((celdas, i) => {
    const v: Record<string, string> = {};
    columnas.forEach((k, j) => { if (k && v[k] === undefined) v[k] = celdas[j] ?? ""; });
    // Planillas donde la categoría va solo en la primera fila del grupo: se arrastra hacia abajo.
    const categoria = (v.categoria ?? "").trim() || ultimaCategoria;
    ultimaCategoria = categoria;
    const precio = leerNumero(v.precio ?? "");
    const costo = leerNumero(v.costo ?? "");
    const f: FilaCarta = {
      fila: i + (conTitulos ? 2 : 1), nombre: (v.nombre ?? "").trim(), categoria, precio,
      descripcion: (v.descripcion ?? "").trim(), costo: costo === null || Number.isNaN(costo) ? null : costo,
    };
    if (!f.nombre) f.error = "Falta el nombre";
    else if (!f.categoria) f.error = "Falta la categoría";
    else if (precio === null || Number.isNaN(precio) || precio < 0) f.error = "Precio inválido";
    else if (costo !== null && (Number.isNaN(costo) || costo < 0)) f.error = "Costo inválido";
    return f;
  });
}

export const PLANTILLA_CSV =
  "nombre;categoria;precio;descripcion;costo\n" +
  "Muzzarella;Pizzas;9500;Salsa de tomate y muzzarella;3200\n" +
  "Fugazzeta;Pizzas;11000;Con cebolla;3800\n" +
  "Coca-Cola 500 ml;Bebidas;2500;;1200\n";

// ── Suba de precios en bloque (misma cuenta que la base: redondeo hacia arriba) ──
export const REDONDEOS = [1, 10, 50, 100, 500, 1000] as const;
export function precioAjustado(precio: number, modo: "porcentaje" | "monto", valor: number, redondeo: number) {
  const bruto = Math.max(modo === "porcentaje" ? precio * (1 + valor / 100) : precio + valor, 0);
  return redondeo <= 1 ? Math.round(bruto * 100) / 100 : Math.ceil(Math.round(bruto * 100) / 100 / redondeo) * redondeo;
}
