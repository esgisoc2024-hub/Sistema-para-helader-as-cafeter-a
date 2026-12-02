// Política de privacidad de Mesa Match. Google Ads y Meta la piden para aprobar anuncios y para usar el Pixel.
// Si cambia algo de lo que se mide o de los proveedores, actualizar el texto y la fecha.
import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource-variable/bricolage-grotesque/standard.css";

export const metadata: Metadata = {
  title: "Política de privacidad · Mesa Match",
  description: "Qué datos guarda Mesa Match, para qué los usa y cómo pedir que los borremos.",
};

const ACTUALIZADA = "2 de diciembre de 2026";
const CONTACTO = "hola@mesamatch.com";

export default function Privacidad() {
  return (
    <div className="lp min-h-dvh">
      <header className="mx-auto flex max-w-3xl items-center gap-4 px-4 py-6">
        <Link href="/" className="lp-marca">Mesa Match</Link>
        <Link href="/registro" className="lp-btn lp-btn-oscuro ml-auto px-4 py-2 text-sm">Crear mi local</Link>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-24">
        <h1 className="lp-titulo mt-6 text-4xl sm:text-5xl">Política de privacidad</h1>
        <p className="mt-3 text-sm text-[var(--lp-suave)]">Última actualización: {ACTUALIZADA}</p>
        <p className="mt-6 text-lg leading-relaxed">
          En pocas palabras: guardamos los datos que necesitás para usar Mesa Match, medimos cómo llegan los locales a
          nuestra página para mejorar la publicidad, y no vendemos los datos de nadie. Los clientes que piden desde la mesa
          no nos dan datos personales.
        </p>

        <div className="lp-legal mt-10 space-y-10 leading-relaxed">
          <Seccion titulo="Quién es responsable">
            <p>
              Mesa Match es un servicio de EMUNÁ, de Argentina. Para cualquier consulta sobre tus datos escribinos a{" "}
              <a href={`mailto:${CONTACTO}`}>{CONTACTO}</a>.
            </p>
          </Seccion>

          <Seccion titulo="Qué datos guardamos">
            <ul>
              <li><b>Cuando creás tu cuenta:</b> tu nombre, el nombre y el tipo de tu local, tu WhatsApp, tu email y el plan que elegiste.
                La contraseña se guarda cifrada; nadie de nuestro equipo puede verla.</li>
              <li><b>Mientras usás el sistema:</b> lo que cargás vos y tu equipo (carta, precios, mesas, pedidos, ventas, caja,
                proveedores, gastos y datos de empleados). Esos datos son de tu local; los guardamos para que el sistema funcione.</li>
              <li><b>Clientes de los locales:</b> para pedir desde la mesa no se pide nombre, teléfono ni email. El pedido en curso
                queda guardado en el propio celular hasta que se envía.</li>
              <li><b>Visitas a esta página:</b> datos de navegación (páginas que se ven, botones que se tocan, tipo de dispositivo,
                ciudad aproximada y de qué anuncio o red social llegó la visita), a través de las herramientas que se explican abajo.</li>
            </ul>
          </Seccion>

          <Seccion titulo="Para qué los usamos">
            <ul>
              <li>Darte acceso al sistema, mantener tu local funcionando y mandarte los correos de la cuenta (confirmación, contraseña, prueba y suscripción).</li>
              <li>Contactarte por WhatsApp o email para ayudarte a configurar el local o por temas de tu plan.</li>
              <li>Saber qué anuncios y canales traen locales interesados, y mostrar anuncios de Mesa Match a dueños de locales gastronómicos.</li>
            </ul>
          </Seccion>

          <Seccion titulo="Herramientas de medición y publicidad (cookies)">
            <p>En las páginas públicas de mesamatch.com (inicio, registro e ingreso) usamos:</p>
            <ul>
              <li><b>Google Tag Manager</b>, que carga las herramientas de abajo.</li>
              <li><b>Google Analytics</b>, para contar visitas y saber cuántas terminan en una cuenta de prueba.</li>
              <li><b>Google Ads</b>, para saber qué anuncios de Google traen cuentas nuevas.</li>
              <li><b>Pixel de Meta</b> (Facebook e Instagram), para medir los anuncios y mostrarlos a personas parecidas a quienes ya se interesaron.</li>
            </ul>
            <p>
              Estas herramientas usan cookies e identificadores del navegador. No les mandamos tu nombre, tu email ni tu teléfono.
              <b> No las usamos en la carta que ven los clientes de los locales</b> cuando entran con el QR.
            </p>
            <p>Si no querés que te midan o te muestren anuncios personalizados:</p>
            <ul>
              <li>Configuración de anuncios de Google: <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">adssettings.google.com</a></li>
              <li>Complemento para desactivar Google Analytics: <a href="https://tools.google.com/dlpage/gaoptout" target="_blank" rel="noopener noreferrer">tools.google.com/dlpage/gaoptout</a></li>
              <li>Preferencias de anuncios de Meta: <a href="https://www.facebook.com/adpreferences" target="_blank" rel="noopener noreferrer">facebook.com/adpreferences</a></li>
              <li>También podés borrar o bloquear las cookies desde la configuración de tu navegador.</li>
            </ul>
          </Seccion>

          <Seccion titulo="Con quién los compartimos">
            <p>No vendemos ni alquilamos datos. Sólo trabajan con ellos los servicios que necesitamos para que Mesa Match funcione:</p>
            <ul>
              <li><b>Supabase</b>: base de datos y cuentas de usuario.</li>
              <li><b>Vercel</b>: donde está publicado el sitio.</li>
              <li><b>Resend</b>: envío de los correos de la cuenta.</li>
              <li><b>Google</b> y <b>Meta</b>: medición y publicidad, como se explica arriba.</li>
            </ul>
            <p>
              Algunos de estos servicios guardan la información en servidores fuera de Argentina. Elegimos proveedores que la
              protegen con medidas de seguridad acordes. Sólo entregaríamos datos a una autoridad si una ley o un juez lo exige.
            </p>
          </Seccion>

          <Seccion titulo="Cuánto tiempo los guardamos">
            <p>
              Mientras tu cuenta esté activa. Si pedís darla de baja, borramos los datos de tu cuenta y de tu local dentro de los
              30 días, salvo lo que la ley nos obligue a conservar (por ejemplo, datos de facturación).
            </p>
          </Seccion>

          <Seccion titulo="Tus derechos">
            <p>
              Podés pedirnos en cualquier momento ver, corregir o borrar tus datos escribiendo a{" "}
              <a href={`mailto:${CONTACTO}`}>{CONTACTO}</a>. Te respondemos dentro de los plazos de la Ley 25.326 de Protección de
              los Datos Personales.
            </p>
            <p className="text-sm text-[var(--lp-suave)]">
              El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma gratuita a
              intervalos no inferiores a seis meses, salvo que se acredite un interés legítimo al efecto conforme lo establecido en
              el artículo 14, inciso 3 de la Ley Nº 25.326. La AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano
              de Control de la Ley Nº 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes
              resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de protección de datos personales.
            </p>
          </Seccion>

          <Seccion titulo="Cambios en esta política">
            <p>
              Si cambiamos algo importante, lo avisamos en esta página y, si tenés cuenta, por email. La fecha de arriba indica
              la última actualización.
            </p>
          </Seccion>
        </div>
      </main>

      <footer className="bg-[var(--lp-espresso)] py-8 text-sm text-white/55">
        <div className="mx-auto flex max-w-3xl flex-wrap gap-5 px-4">
          <Link href="/" className="hover:text-white">Inicio</Link>
          <Link href="/registro" className="hover:text-white">Crear mi local</Link>
          <a href={`mailto:${CONTACTO}`} className="hover:text-white">{CONTACTO}</a>
        </div>
      </footer>
    </div>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="lp-titulo text-2xl sm:text-3xl">{titulo}</h2>
      {children}
    </section>
  );
}
