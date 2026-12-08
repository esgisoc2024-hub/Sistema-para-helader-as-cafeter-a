import Link from "next/link";
import Image from "next/image";
import "@fontsource-variable/bricolage-grotesque/standard.css";
import { Movimiento } from "@/components/Movimiento";
import { Recorrido, type Momento } from "@/components/Recorrido";
import { VideoPresentacion } from "@/components/VideoPresentacion";
import { TituloCristal } from "@/components/TituloCristal";
import { OrbitaRubros, type Rubro } from "@/components/OrbitaRubros";
import { RielComandas } from "@/components/RielComandas";
import { precio } from "@/lib/formato";
import { INSTAGRAM } from "@/lib/medicion";
import { EMAIL_CONTACTO } from "@/lib/contacto";
import { DIAS_PRUEBA_BASE, PRECIOS_BASE } from "@/lib/suscripcion";
// Fotos de Unsplash (licencia Unsplash: uso comercial libre). Créditos en el pie y en docs/creditos-fotos.md
import latte from "../../public/inicio/latte-barista.webp";
import conoFlorencia from "../../public/inicio/cono-florencia.webp";
import cafeBiscotti from "../../public/inicio/cafe-biscotti.webp";
import barraCafe from "../../public/inicio/barra-cafe.webp";
import salonCafe from "../../public/inicio/salon-cafe.webp";
import rCafeteria from "../../public/inicio/rubros/cafeteria.webp";
import rRestaurante from "../../public/inicio/rubros/restaurante.webp";
import rBar from "../../public/inicio/rubros/bar.webp";
import rPizzeria from "../../public/inicio/rubros/pizzeria.webp";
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
  { nombre: "Heladería", foto: vitrina, alt: "Helado artesanal de limón en la vitrina",
    texto: "Cucurucho, vasito o kilo. El cliente elige los sabores desde la mesa y, si se termina el pistacho, desaparece de la carta con un toque." },
  { nombre: "Cafetería", foto: rCafeteria, alt: "Latte con arte en la espuma",
    texto: "Tipo de leche, tamaño y extras sin errores. La mañana sale más rápida y la barra sabe qué mesa sigue." },
  { nombre: "Restaurante", foto: rRestaurante, alt: "Chef terminando un plato con salsa",
    texto: "La comanda llega a la cocina con la mesa y los minutos de espera. El mozo cobra desde el mapa de mesas." },
  { nombre: "Bar", foto: rBar, alt: "Trago ámbar servido sobre un hielo grande",
    texto: "Otra vuelta sin levantar la mano: la mesa pide la ronda o la cuenta desde el celular y la barra lo ve al instante." },
  { nombre: "Pizzería", foto: rPizzeria, alt: "Pizza napolitana saliendo del horno de leña",
    texto: "Mitad y mitad, gustos y extras en la carta. En el mostrador, los pedidos para llevar en la misma pantalla." },
  { nombre: "Hamburguesería", foto: rHamburgueseria, alt: "Hamburguesa con papas fritas sobre fondo oscuro",
    texto: "Punto de la carne, sin cebolla, extra cheddar: cada detalle llega escrito a la plancha." },
  { nombre: "Brunch", foto: rBrunch, alt: "Tostadas francesas con arándanos y banana",
    texto: "El domingo de salón lleno se ordena solo: cada mesa pide a su ritmo y la cocina recibe todo en orden." },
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
          <div className="hidden flex-1 justify-center gap-7 text-[15px] md:flex">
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
        {/* ── Portada: el riel de comandas de la cocina y el título grande ── */}
        <section className="lp-portada">
          <RielComandas />
          <div className="lp-portada-cuerpo mx-auto max-w-6xl px-4">
            <h1 className="lp-titulo lp-titulo-portada">
              <TituloCristal texto="Que nadie en tu salón espere de más.">Que nadie en tu salón espere de más.</TituloCristal>
            </h1>
            <div className="lp-portada-pie">
              <p className="max-w-md text-lg leading-relaxed">
                El cliente pide desde la mesa con un QR y la comanda llega a la barra con su campanita.
                Si una mesa llama al mozo, lo ven al instante.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link href="/registro" className="lp-btn lp-btn-crema">Crear mi local</Link>
                <Link href={DEMO} className="lp-btn lp-btn-linea">Probar la carta</Link>
              </div>
            </div>
            <p aria-hidden className="lp-pista">Tocá el título o una comanda.</p>
          </div>
        </section>

        {/* ── Frase ── */}
        <section className="mx-auto max-w-4xl px-4 py-24 text-center">
          <p data-revelar className="lp-titulo text-3xl leading-snug sm:text-[2.6rem]">
            Los lugares cambian. La sensación de ser bien atendido es la que hace volver.
          </p>
        </section>

        {/* ── Video de presentación ── */}
        <section id="video" aria-label="Video de presentación" className="mx-auto max-w-5xl scroll-mt-10 px-4 pb-24">
          <div data-revelar>
            <VideoPresentacion src="/inicio/presentacion.mp4" portada="/inicio/presentacion-portada.webp"
              titulo="Mesa Match en 10 segundos: el cliente pide con un QR, la barra lo ve al instante y sirve para todo gastronómico" />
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
            <h2 data-revelar className="lp-titulo mt-3 max-w-2xl text-4xl leading-tight sm:text-5xl">Lo que pasa hoy, y cómo cambia.</h2>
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

        {/* ── Rubros: órbita de fotos ── */}
        <section id="rubros" className="lp-rubros scroll-mt-10">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="lp-titulo lp-h2 max-w-3xl">Heladerías, cafés, bares, pizzerías y restaurantes.</h2>
            <p className="mt-4 max-w-xl text-lg text-[var(--lp-suave)]">La misma carta por QR y la misma barra en vivo, ajustadas a cómo trabaja cada local. Apuntá a una foto para ver cómo.</p>
          </div>
          <OrbitaRubros rubros={RUBROS} />
        </section>

        {/* ── Probalo ahora ── */}
        <section className="mx-auto max-w-3xl px-4 py-24 text-center">
          <div data-revelar>
            <h2 className="lp-titulo mt-3 text-4xl leading-tight sm:text-5xl">Sentate en la mesa 1 de nuestra heladería de prueba.</h2>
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
            <Image src={barraCafe} alt="Barra de un café con cafetera y tazas" sizes="50vw" className="h-full w-full object-cover" />
          </div>
          <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 md:grid-cols-[1fr_1.1fr]">
            <div data-revelar>
              <h2 className="lp-titulo mt-3 text-4xl leading-tight sm:text-5xl">Ninguna mesa queda esperando.</h2>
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
                  ["Nuevos", "Mesa 7", "1 × Vasito 1/4 kg", "Pistacho, dulce de leche"],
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
          <h2 data-revelar className="lp-titulo lp-h2">Una pantalla para cada uno.</h2>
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
              <h2 className="lp-titulo mt-3 text-4xl sm:text-5xl">Mes a mes, sin permanencia.</h2>
              <p className="mt-3 text-[var(--lp-suave)]">Probalo {config.dias_prueba} días gratis, sin tarjeta.</p>
            </div>
            <div className="mt-12 grid gap-6 md:grid-cols-2">
              {PLANES.map((p, i) => (
                <article key={p.nombre} data-revelar style={{ transitionDelay: `${i * 0.12}s` }}
                  className={`flex flex-col rounded-[28px] p-9 ${p.destacado ? "lp-oscuro" : "border border-[var(--lp-linea)] bg-[var(--lp-papel)]"}`}>
                  <h3 className="lp-titulo text-4xl">{p.nombre}</h3>
                  <p className={`mt-1 text-lg ${p.destacado ? "text-[var(--lp-laton)]" : "text-[var(--lp-suave)]"}`}>{p.para}</p>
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
          <h2 data-revelar className="lp-titulo lp-h2 text-center">Preguntas frecuentes.</h2>
          <div className="mt-8 divide-y divide-[var(--lp-linea)] border-y border-[var(--lp-linea)]">
            {PREGUNTAS.map((q) => (
              <details key={q.p} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4">
                  <span className="lp-titulo text-xl">{q.p}</span>
                  <span aria-hidden className="text-2xl text-[var(--lp-salvia)] transition group-open:rotate-45">+</span>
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
                        <h2 className="lp-titulo mt-3 text-4xl text-white sm:text-6xl">Tu próximo sábado, sin mesas esperando.</h2>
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
            <a href={INSTAGRAM} target="_blank" rel="noopener noreferrer" className="hover:text-white">Instagram</a>
            <Link href="/privacidad" className="hover:text-white">Privacidad</Link>
            <Link href="/terminos" className="hover:text-white">Términos</Link>
            <a href={`mailto:${EMAIL_CONTACTO}`} className="hover:text-white">Contacto</a>
          </span>
          <p className="w-full text-xs text-white/35">Fotos: {CREDITOS.join(", ")} en Unsplash.</p>
        </div>
      </footer>
    </div>
  );
}
