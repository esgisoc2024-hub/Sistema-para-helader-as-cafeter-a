import type { Metadata } from "next";
import { PaginaLegal } from "@/components/PaginaLegal";
import { EMAIL_CONTACTO } from "@/lib/contacto";

export const metadata: Metadata = { title: "Política de privacidad · Mesa Match", alternates: { canonical: "/privacidad" } };

export default function Privacidad() {
  return (
    <PaginaLegal titulo="Política de privacidad">
      <p>
        Mesa Match es un sistema de pedidos en mesa y gestión para locales gastronómicos, desarrollado y operado por EMUNÁ (Buenos Aires, Argentina).
        Esta política explica qué datos recibimos, para qué los usamos y cómo podés ejercer tus derechos, de acuerdo con la Ley 25.326 de Protección de los Datos Personales.
      </p>

      <h2>Qué datos recibimos</h2>
      <ul>
        <li><strong>Del dueño o encargado del local</strong>: nombre, email, teléfono, nombre del local, rubro y plan elegido, y la contraseña (que se guarda cifrada).</li>
        <li><strong>Del uso del sistema</strong>: la carta, las mesas, los pedidos y los reportes que el local carga o genera. Esos datos son del local; Mesa Match los procesa para brindarle el servicio.</li>
        <li><strong>De quienes visitan el sitio</strong>: datos técnicos de navegación (páginas vistas, clics en botones, tipo de dispositivo) mediante cookies y tecnologías similares.</li>
        <li><strong>De los comensales</strong> que piden desde la mesa: sólo lo que el pedido necesita (mesa, productos y, si el local lo pide, un nombre).</li>
      </ul>

      <h2>Para qué los usamos</h2>
      <ul>
        <li>Crear y mantener tu cuenta y tu local, y darte soporte.</li>
        <li>Enviarte correos del servicio (confirmación de cuenta, avisos de la prueba gratis, suscripción y cobros).</li>
        <li>Medir y mejorar el sitio y nuestra publicidad (ver "Cookies y publicidad").</li>
        <li>Cumplir obligaciones legales y prevenir fraudes o usos indebidos.</li>
      </ul>
      <p>No vendemos tus datos personales.</p>

      <h2>Cookies y publicidad</h2>
      <p>
        Usamos Google Tag Manager para cargar herramientas de medición: Google Analytics, Google Ads y el Píxel de Meta (Facebook e Instagram).
        Estas herramientas guardan cookies o identificadores en tu navegador y reciben información sobre cómo usás el sitio (por ejemplo, que tocaste "Crear mi local" o que creaste una cuenta de prueba).
        Con eso medimos qué anuncios funcionan y mostramos anuncios de Mesa Match a personas que visitaron el sitio.
        Podés bloquear o borrar las cookies desde la configuración de tu navegador, y administrar tus preferencias de anuncios en
        {" "}<a href="https://www.facebook.com/settings/?tab=ads" target="_blank" rel="noopener noreferrer">Meta</a>{" "}y{" "}
        <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Google</a>.
      </p>

      <h2>Con quién compartimos datos</h2>
      <p>Sólo con los proveedores que hacen posible el servicio, que los tratan por nuestra cuenta:</p>
      <ul>
        <li>Infraestructura y base de datos (Vercel y Supabase).</li>
        <li>Envío de correos del servicio.</li>
        <li>Cobro de suscripciones (Mercado Pago). No guardamos los datos de tu tarjeta.</li>
        <li>Medición y publicidad (Google y Meta), según lo explicado arriba.</li>
      </ul>
      <p>Algunos de estos proveedores pueden almacenar datos en servidores fuera de Argentina.</p>

      <h2>Cuánto tiempo los guardamos</h2>
      <p>Mientras tu cuenta esté activa y el tiempo necesario para cumplir obligaciones legales. Si cerrás tu cuenta, podemos eliminar o anonimizar tus datos cuando lo pidas.</p>

      <h2>Tus derechos</h2>
      <p>
        Podés acceder, rectificar, actualizar y suprimir tus datos escribiéndonos a <a href={`mailto:${EMAIL_CONTACTO}`}>{EMAIL_CONTACTO}</a>.
        La Agencia de Acceso a la Información Pública, como órgano de control de la Ley 25.326, tiene la atribución de atender las denuncias y reclamos de quienes consideren afectados sus derechos.
      </p>

      <h2>Cambios</h2>
      <p>Si cambiamos esta política, actualizamos la fecha de arriba y, si el cambio es importante, te avisamos por email.</p>
    </PaginaLegal>
  );
}
