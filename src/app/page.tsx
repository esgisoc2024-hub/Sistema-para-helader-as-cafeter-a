import Link from "next/link";
import Image from "next/image";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "@fontsource-variable/manrope";
import { Movimiento } from "@/components/Movimiento";
import { Recorrido, type Momento } from "@/components/Recorrido";
import { VideoPresentacion } from "@/components/VideoPresentacion";
import { ImpresoraComandas } from "@/components/ImpresoraComandas";
import { TituloCristal } from "@/components/TituloCristal";
import { RielRubros, type Rubro } from "@/components/RielRubros";
import { precio } from "@/lib/formato";
import { DIAS_PRUEBA_BASE, PRECIOS_BASE } from "@/lib/suscripcion";
// Fotos de Unsplash (licencia Unsplash: uso comercial libre). Créditos en el pie y en docs/creditos-fotos.md
import latte from "../../public/inicio/latte-barista.webp";
import conoFlorencia from "../../public/inicio/cono-florencia.webp";
import cafeBiscotti from "../../public/inicio/cafe-biscotti.webp";
import barraCafe from "../../public/inicio/barra-cafe.webp";
import salonCafe from "../../public/inicio/salon-cafe.webp";
import rHeladeria from "../../public/inicio/rubros/heladeria.webp";
import rCafeteria from "../../public/inicio/rubros/cafeteria.webp";
import rRestaurante from "../../public/inicio/rubros/restaurante.webp";
import rBar from "../../public/inicio/rubros/bar.webp";
import rPizzeria from "../../public/inicio/rubros/pizzeria.webp";
import rPanaderia from "../../public/inicio/rubros/panaderia.webp";
import rHamburgueseria from "../../public/inicio/rubros/hamburgueseria.webp";
import rBrunch from "../../public/inicio/rubros/brunch.webp";
import vitrina from "../../public/inicio/vitrina-helado.webp";

// Mesa 1 de "Heladería Demo": carta de prueba en modo demo (no crea pedidos reales).
const DEMO = "/m/e6b698b6ab?demo=1";

const MOMENTOS: Momento[] = [
  { sobre: "Se sienta", titulo: "Abre tu carta con el QR.", texto: "Sin descargar nada. Tu carta con fotos, tus colores y tu logo, en el celular de cada cliente.",
    foto: cafeBiscotti, alt: "", pantalla: "carta" },
  { sobre: "Elige", titulo: "Pistacho, dulce de leche y frutilla.", texto: "Sabores, tipo de leche, tamaño y extras. Lo que no hay, no aparece: un toque en “sin stock” y listo.",
    foto: conoFlorencia, alt: "", pantalla: "sabores" },
  { sobre: "Confirma", titulo: "Y sigue su pedido desde la mesa.", texto: "Recibido, preparando, en camino. Nadie levanta la mano para preguntar cuánto falta.",
    foto: latte, alt: "", pantalla: "enviado" },
  { sobre: "Suena la barra", titulo: "La campanita nunca se apaga.", texto: "La comanda llega al instante, con sonido. Y si una mesa llama al mozo, salta un cartel que no se va hasta que alguien va.",
    foto: barraCafe, alt: "", pantalla: "barra" },
];

const DOLORES = [
  { hoy: "Quince minutos esperando que alguien tome el pedido.", con: "El cliente pide desde la mesa apenas se sienta, y la comanda suena en la barra en ese momento." },
  { hoy: "Se terminó el chocolate amargo y el mozo se entera cuando ya lo anotó.", con: "Un toque en “sin stock” y ese sabor desaparece de la carta de todas las mesas." },
  { hoy: "La mesa 4 levanta la mano y nadie la ve.", con: "La barra recibe un cartel grande con sonido: “Mesa 4 llama al mozo”. Hasta que alguien va." },
];

const RUBROS: Rubro[] = [
  { nombre: "Heladería", lado: "Lado A · Sabores", foto: rHeladeria, alt: "Cucurucho de helado de limón", color: "#e8d27a",
    texto: "Cucurucho, vasito o kilo: el cliente elige los sabores desde la mesa y, si se termina el pistacho, desaparece de la carta con un toque." },
  { nombre: "Cafetería", lado: "Lado A · Espresso", foto: rCafeteria, alt: "Latte con arte en la espuma", color: "#c9a96e",
    texto: "Tipo de leche, tamaño y extras sin errores. La mañana sale más rápida y la barra sabe qué mesa sigue." },
  { nombre: "Restaurante", lado: "Lado B · Salón", foto: rRestaurante, alt: "Chef terminando un plato con salsa", color: "#b0603e",
    texto: "La comanda llega a la cocina con la mesa y los minutos de espera; el mozo cobra desde el mapa de mesas." },
  { nombre: "Bar", lado: "Lado B · Noche", foto: rBar, alt: "Trago ámbar servido sobre un hielo grande", color: "#8f4527",
    texto: "Segunda vuelta sin levantar la mano: la mesa pide otra ronda o la cuenta desde el celular y la barra lo ve al instante." },
  { nombre: "Pizzería", lado: "Lado A · Horno", foto: rPizzeria, alt: "Pizza napolitana saliendo del horno de leña", color: "#d9784a",
    texto: "Mitad y mitad, gustos y extras en la carta. Y en el mostrador, los pedidos para llevar en la misma pantalla." },
  { nombre: "Panadería", lado: "Lado A · Mostrador", foto: rPanaderia, alt: "Bandeja de medialunas y facturas", color: "#e2b77d",
    texto: "Venta por mostrador y mesas en el mismo sistema, con lo más vendido de cada día en los reportes." },
  { nombre: "Hamburguesería", lado: "Lado B · Plancha", foto: rHamburgueseria, alt: "Hamburguesa con papas fritas sobre fondo oscuro", color: "#a7864d",
    texto: "Punto de la carne, sin cebolla, extra cheddar: cada detalle llega escrito a la plancha, sin teléfono descompuesto." },
  { nombre: "Brunch", lado: "Lado A · Domingo", foto: rBrunch, alt: "Tostadas francesas con arándanos y banana", color: "#6f7d5f",
    texto: "Los domingos de salón lleno se ordenan solos: cada mesa pide a su ritmo y la cocina recibe todo en orden." },
];

const ROLES = [
  { quien: "Tu cliente", texto: "Ve la carta con fotos, arma su pedido, sigue cómo avanza y llama al mozo o pide la cuenta desde el celular." },
  { quien: "Tu barra", texto: "Comandas en orden de llegada, campanita siempre activa, cartel cuando una mesa llama y botón de “sin stock”." },
  { quien: "Tus mozos", texto: "Mapa de mesas: libres, ocupadas, pidiendo la cuenta. Cobran en efectivo, QR o tarjeta y liberan la mesa." },
  { quien: "Vos", texto: "Tu carta, tus precios, tu logo y tus colores. Ventas, sabores más pedidos y tiempos de espera." },
];

// Precios y días de prueba: los carga la administradora en /admin (se leen de la base cada una hora).
export const revalidate = 3600;
async function leerConfig(): Promise<{ dias_prueba: number; precios: { basico: number; premium: number } }> {
  const base = { dias_prueba: DIAS_PRUEBA_BASE, precios: PRECIOS_BASE };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, clave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !clave) return base;
  try {
    const r = await fetch(`${url}/rest/v1/rpc/config_publica`, {
      method: "POST", headers: { apikey: clave, "Content-Type": "application/json" }, body: "{}", next: { revalidate: 3600 },
    });
    return r.ok ? { ...base, ...(await r.json()) } : base;
  } catch { return base; }
}

const PLANES = [
  { nombre: "Básico", clave: "basico" as const, para: "Para ordenar el salón",
    incluye: ["Carta por QR con tu marca", "Comandas con campanita siempre activa", "Aviso en la barra cuando una mesa llama", "Mapa de mesas y cobro", "Sabores y opciones por producto", "Reportes de ventas y espera"] },
  { nombre: "Premium", clave: "premium" as const, para: "Para saber si ganás plata", destacado: true,
    incluye: ["Todo lo del plan Básico", "Caja: apertura y cierre", "Libro diario", "Cuentas por pagar y gastos fijos", "Proveedores, costos y deudas", "Cuentas por cobrar", "Empleados y sueldos con comisiones", "Costos, márgenes y resultado del mes"] },
];

const PREGUNTAS = [
  { p: "¿Tengo que comprar equipos?", r: "No. Funciona en el navegador de cualquier celular, tablet o computadora. Para la barra alcanza con una tablet o un celular que ya tengas." },
  { p: "¿Mis clientes tienen que descargar una app?", r: "No. Escanean el QR con la cámara y la carta se abre en el navegador." },
  { p: "¿Y si la barra no escucha la campanita?", r: "La campanita vuelve a sonar cada minuto mientras haya comandas sin empezar, y cuando una mesa llama aparece un cartel grande que no se va hasta que alguien toca “Voy”." },
  { p: "¿El cliente paga desde el celular?", r: "No. El sistema registra el pedido y la cuenta; el cobro lo seguís haciendo como siempre: efectivo, posnet o tu QR de Mercado Pago. Sin comisiones nuevas." },
  { p: "¿Emite factura electrónica?", r: "Todavía no. La facturación la seguís haciendo con tu sistema actual." },
  { p: "¿Cómo pago el plan?", r: "Con Mercado Pago, como una suscripción mensual: se debita solo cada mes y no tenés que acordarte de nada." },
  { p: "¿Hay permanencia?", r: "No. Se paga mes a mes y lo das de baja cuando quieras desde Mercado Pago." },
];

const CREDITOS = ["Haberdoedas", "Urban Gyllström", "Adam Jaime", "Fabrizio Pullara", "Mink Mingle", "amin ramezani", "Joseph Gonzalez", "carlos lugo", "Di Bella Coffee", "Vanessa", "Sadia Alam", "Jonathan Borba", "Petr Sevcovic"];

export default async function Inicio() {
  const config = await leerConfig();
  return (
    <div className="lp">
      <Movimiento />

      <header className="lp-cabecera">
        <nav aria-label="Principal" className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-4">
          <Link href="/" className="lp-marca whitespace-nowrap">Mesa Match</Link>
          <div className="hidden flex-1 justify-center gap-7 text-[13px] tracking-[0.14em] uppercase md:flex">
            <a href="#como-funciona" className="lp-enlace">Cómo funciona</a>
            <a href="#rubros" className="lp-enlace">Rubros</a>
            <a href="#barra" className="lp-enlace">La barra</a>
            <a href="#planes" className="lp-enlace">Planes</a>
            <a href="#preguntas" className="lp-enlace">Preguntas</a>
          </div>
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <Link href="/login" className="lp-enlace hidden px-2 text-sm sm:inline">Ingresar</Link>
            <Link href="/registro" className="lp-btn lp-btn-claro whitespace-nowrap">Crear mi local</Link>
          </div>
        </nav>
      </header>

      <main>
        {/* ── Portada editorial: foto real de la barra y la comanda impresa al instante ── */}
        <section className="lp-portada">
          <div className="mx-auto grid min-h-[100svh] max-w-6xl items-center gap-14 px-4 pb-16 pt-28 md:grid-cols-[1fr_0.95fr] md:gap-16">
            <div className="lp-entrada">
              <p className="lp-sobre">Pedidos en mesa · Para gastronómicos</p>
              <h1 className="lp-titulo mt-5 text-[2.9rem] leading-[1.02] sm:text-6xl md:text-[4.4rem]">
                <TituloCristal texto="Que nadie en tu salón espere de más.">
                  Que nadie en tu salón <em>espere</em> de más.
                </TituloCristal>
              </h1>
              <p aria-hidden className="lp-mano mt-2 text-xl text-[var(--lp-terracota)]">tocá el título ↑</p>
              <p className="mt-6 max-w-md text-lg leading-relaxed text-[var(--lp-suave)]">
                Tus clientes piden desde la mesa con un QR. La comanda llega a la barra con su campanita, y si una mesa llama al mozo, lo ven al instante.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link href="/registro" className="lp-btn lp-btn-oscuro">Crear mi local</Link>
                <Link href={DEMO} className="lp-btn lp-btn-borde">Probar la carta</Link>
              </div>
              <dl className="mt-12 grid max-w-md grid-cols-3 gap-6 border-t border-[var(--lp-linea)] pt-6">
                {[["0 min", "del QR a la barra"], ["Sin app", "para tus clientes"], ["Mes a mes", "sin permanencia"]].map(([n, t]) => (
                  <div key={n}><dt className="lp-titulo text-2xl">{n}</dt><dd className="mt-1 text-sm text-[var(--lp-suave)]">{t}</dd></div>
                ))}
              </dl>
            </div>

            <div className="lp-entrada relative mx-auto w-full max-w-[460px]" style={{ animationDelay: "0.15s" }}>
              <figure className="lp-foto-portada">
                <Image src={vitrina} alt="Helado artesanal de limón en la vitrina de una heladería, con su cartelito" priority sizes="(min-width: 768px) 460px, 92vw"
                  className="lp-respira-lento h-full w-full object-cover" />
              </figure>
              {/* Impresora de comandas apoyada en el borde de la foto: el papel sale por la ranura */}
              <ImpresoraComandas className="lp-impresora" />
              <p className="lp-pie-foto">En tiempo real.</p>
            </div>
          </div>
        </section>

        {/* ── Frase ── */}
        <section className="mx-auto max-w-4xl px-4 py-24 text-center">
          <p data-revelar className="lp-titulo text-3xl leading-snug sm:text-[2.6rem]">
            Los lugares cambian. <em>La sensación de ser bien atendido</em> es la que hace volver.
          </p>
        </section>

        {/* ── Video de presentación ── */}
        <section id="video" aria-label="Video de presentación" className="mx-auto max-w-5xl scroll-mt-10 px-4 pb-24">
          <div data-revelar>
            <VideoPresentacion src="/inicio/presentacion.mp4" portada="/inicio/presentacion-portada.webp"
              titulo="Mesa Match en una heladería: cómo pide el cliente y cómo llega a la barra" />
          </div>
          <p data-revelar className="mt-5 text-center text-sm text-[var(--lp-suave)]">10 segundos para ver el sistema funcionando en un salón.</p>
        </section>

        {/* ── Un pedido en cuatro tiempos (sección fija con scroll) ── */}
        <section id="como-funciona" aria-label="Cómo funciona" className="scroll-mt-0">
          <Recorrido momentos={MOMENTOS} />
        </section>

        {/* ── Problemas del salón ── */}
        <section className="lp-banda py-24">
          <div className="mx-auto max-w-6xl px-4">
            <p data-revelar className="lp-sobre">Un sábado a la tarde</p>
            <h2 data-revelar className="lp-titulo mt-3 max-w-2xl text-4xl leading-tight sm:text-5xl">Lo que pasa hoy, <em>y cómo cambia.</em></h2>
            <ul className="mt-12 grid gap-px overflow-hidden rounded-[28px] bg-[var(--lp-linea)] md:grid-cols-3">
              {DOLORES.map((d, i) => (
                <li key={d.hoy} data-revelar style={{ transitionDelay: `${i * 0.12}s` }} className="flex flex-col bg-[var(--lp-papel)] p-8">
                  <p className="lp-sobre text-[var(--lp-terracota)]">Hoy</p>
                  <p className="lp-titulo mt-3 text-[1.45rem] leading-snug">{d.hoy}</p>
                  <span aria-hidden className="my-6 h-px w-10 bg-[var(--lp-laton)]" />
                  <p className="lp-sobre text-[var(--lp-salvia)]">Con Mesa Match</p>
                  <p className="mt-2 leading-relaxed text-[var(--lp-suave)]">{d.con}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ── Para cada gastronómico: riel de discos ── */}
        <section id="rubros" className="scroll-mt-20 overflow-hidden py-24">
          <div className="mx-auto max-w-6xl px-4">
            <div data-revelar className="grid gap-6 md:grid-cols-[1fr_auto] md:items-end">
              <div>
                <p className="lp-sobre">Para gastronómicos</p>
                <h2 className="lp-titulo mt-3 max-w-2xl text-4xl leading-tight sm:text-6xl">Cada local tiene su ritmo. <em>Elegí el tuyo.</em></h2>
              </div>
              <p className="max-w-xs text-[var(--lp-suave)]">Heladerías, cafés, bares, pizzerías, restaurantes: la misma carta por QR y la misma barra en vivo, a tu manera.</p>
            </div>
          </div>
          <div data-revelar className="mt-14"><RielRubros rubros={RUBROS} /></div>
        </section>

        {/* ── Probalo ahora ── */}
        <section className="mx-auto max-w-3xl px-4 py-24 text-center">
          <div data-revelar>
            <p className="lp-sobre">Probalo ahora</p>
            <h2 className="lp-titulo mt-3 text-4xl leading-tight sm:text-5xl">Sentate en la mesa 1 <em>de nuestra heladería de prueba.</em></h2>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-[var(--lp-suave)]">
              Abrí la carta como lo haría tu cliente: elegí sabores, mirá cómo se arma el pedido y sentí lo simple que es.
              Es una demo: no se envía nada de verdad.
            </p>
            <Link href={DEMO} className="lp-btn lp-btn-oscuro mt-8">Abrir la carta de prueba</Link>
          </div>
        </section>

        {/* ── La barra: campanita siempre activa y cartel de mesas que llaman ── */}
        <section id="barra" className="lp-oscuro relative scroll-mt-20 overflow-hidden py-24">
          <div aria-hidden className="lp-barra-fondo">
            <Image src={barraCafe} alt="" sizes="50vw" className="h-full w-full object-cover" />
          </div>
          <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 md:grid-cols-[1fr_1.1fr]">
            <div data-revelar>
              <p className="lp-sobre text-[var(--lp-laton)]">Para la barra</p>
              <h2 className="lp-titulo mt-3 text-4xl leading-tight sm:text-5xl">Ninguna mesa <em>queda esperando.</em></h2>
              <ul className="mt-8 space-y-5 text-white/75">
                <li className="flex gap-4"><span aria-hidden className="lp-icono">🔔</span>
                  <span><b className="block text-white">Campanita siempre activa</b>Suena con cada comanda nueva y vuelve a sonar si un pedido lleva más de 3 minutos sin empezar.</span></li>
                <li className="flex gap-4"><span aria-hidden className="lp-icono">✋</span>
                  <span><b className="block text-white">Cartel cuando una mesa llama</b>“Mesa 4 llama al mozo”, grande y con un sonido distinto, hasta que alguien toca “Voy”.</span></li>
                <li className="flex gap-4"><span aria-hidden className="lp-icono">🧾</span>
                  <span><b className="block text-white">Pedidos de cuenta a la vista</b>Las mesas que quieren pagar se distinguen de un vistazo.</span></li>
              </ul>
            </div>

            <div data-revelar aria-label="Pantalla de la barra: llega una comanda y la mesa 4 llama al mozo" role="img" className="lp-tablet">
              <div className="flex items-center justify-between">
                <p className="lp-titulo text-xl">Comandas</p>
                <span className="lp-chip"><span className="lp-punto" />Campanita activa</span>
              </div>
              <div className="lp-cartel">
                <span className="lp-cartel-icono">🔔</span>
                <span className="flex-1"><b className="lp-titulo block text-2xl leading-none">Mesa 4</b><span className="text-sm text-white/85">Llama al mozo · recién</span></span>
                <span className="lp-cartel-voy">Voy</span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-[12px]">
                {([
                  ["Nuevos", "Mesa 7", "1 × Vasito 1/4 kg", "Pistacho · Dulce de leche"],
                  ["Preparando", "Mesa 2", "2 × Flat white", "Leche de almendras"],
                  ["Para entregar", "Mesa 5", "1 × Affogato", ""],
                ] as const).map(([titulo, m, i, o], c) => (
                  <div key={titulo} className="rounded-2xl bg-[var(--lp-lino)] p-2">
                    <p className="px-1 text-[11px] tracking-wider text-[var(--lp-suave)] uppercase">{titulo}</p>
                    <div className={`mt-2 rounded-xl bg-white p-2 ${c === 0 ? "lp-comanda" : ""}`}>
                      <p className="lp-titulo text-base">{m}</p>
                      <p className="font-bold">{i}</p>
                      {o && <p className="text-[var(--lp-suave)]">{o}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── Para cada uno ── */}
        <section className="mx-auto max-w-6xl px-4 py-24">
          <p data-revelar className="lp-sobre">Una pantalla para cada uno</p>
          <ul className="mt-10 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {ROLES.map((r, i) => (
              <li key={r.quien} data-revelar style={{ transitionDelay: `${i * 0.1}s` }} className="border-t border-[var(--lp-espresso)] pt-5">
                <p className="lp-titulo text-2xl">{r.quien}</p>
                <p className="mt-2 leading-relaxed text-[var(--lp-suave)]">{r.texto}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* ── Planes ── */}
        <section id="planes" className="lp-banda scroll-mt-20 py-24">
          <div className="mx-auto max-w-5xl px-4">
            <div data-revelar className="text-center">
              <p className="lp-sobre">Planes</p>
              <h2 className="lp-titulo mt-3 text-4xl sm:text-5xl">Mes a mes, <em>sin permanencia.</em></h2>
              <p className="mt-3 text-[var(--lp-suave)]">Probalo {config.dias_prueba} días gratis, sin tarjeta.</p>
            </div>
            <div className="mt-12 grid gap-6 md:grid-cols-2">
              {PLANES.map((p, i) => (
                <article key={p.nombre} data-revelar style={{ transitionDelay: `${i * 0.12}s` }}
                  className={`flex flex-col rounded-[28px] p-9 ${p.destacado ? "lp-oscuro" : "border border-[var(--lp-linea)] bg-[var(--lp-papel)]"}`}>
                  <h3 className="lp-titulo text-4xl">{p.nombre}</h3>
                  <p className={`lp-mano mt-1 text-2xl ${p.destacado ? "text-[var(--lp-laton)]" : "text-[var(--lp-terracota)]"}`}>{p.para}</p>
                  <p className="mt-4"><span className="lp-titulo text-4xl">{precio(config.precios[p.clave])}</span> <span className="opacity-70">/ mes</span></p>
                  <ul className="mt-6 flex-1 space-y-3">
                    {p.incluye.map((x) => (
                      <li key={x} className="flex gap-3"><span aria-hidden className="text-[var(--lp-laton)]">—</span>{x}</li>
                    ))}
                  </ul>
                  <Link href={`/registro?plan=${p.clave}`} className={`lp-btn mt-9 w-full ${p.destacado ? "lp-btn-laton" : "lp-btn-oscuro"}`}>
                    Empezar con {p.nombre}
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ── Preguntas ── */}
        <section id="preguntas" className="scroll-mt-20 mx-auto max-w-3xl px-4 py-24">
          <p data-revelar className="lp-sobre text-center">Preguntas frecuentes</p>
          <div className="mt-8 divide-y divide-[var(--lp-linea)] border-y border-[var(--lp-linea)]">
            {PREGUNTAS.map((q) => (
              <details key={q.p} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4">
                  <span className="lp-titulo text-xl">{q.p}</span>
                  <span aria-hidden className="text-2xl text-[var(--lp-laton)] transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 leading-relaxed text-[var(--lp-suave)]">{q.r}</p>
              </details>
            ))}
          </div>
        </section>

        {/* ── Cierre ── */}
        <section className="lp-cierre">
          <Image src={salonCafe} alt="" aria-hidden fill sizes="100vw" className="lp-respira object-cover" />
          <div className="relative mx-auto max-w-3xl px-4 py-32 text-center">
            <p className="lp-mano text-3xl text-[var(--lp-laton)]">los lugares cambian, la sensación queda.</p>
            <h2 className="lp-titulo mt-3 text-4xl text-white sm:text-6xl">Tu próximo sábado, <em>sin mesas esperando.</em></h2>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              <Link href="/registro" className="lp-btn lp-btn-laton">Crear mi local</Link>
              <Link href={DEMO} className="lp-btn lp-btn-linea">Probar la carta</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-[var(--lp-espresso)] py-10 text-sm text-white/55">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4">
          <span className="lp-marca text-white">Mesa Match</span>
          <span>Pedidos en mesa para gastronómicos.</span>
          <span className="ml-auto flex gap-5">
            <Link href="/login" className="hover:text-white">Ingresar</Link>
            <Link href="/registro" className="hover:text-white">Crear mi local</Link>
          </span>
          <p className="w-full text-xs text-white/35">Fotos: {CREDITOS.join(", ")} en Unsplash.</p>
        </div>
      </footer>
    </div>
  );
}
