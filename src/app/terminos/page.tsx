import type { Metadata } from "next";
import Link from "next/link";
import { PaginaLegal } from "@/components/PaginaLegal";
import { DIAS_PRUEBA_BASE, PRECIOS_BASE } from "@/lib/suscripcion";
import { precio } from "@/lib/formato";

export const metadata: Metadata = { title: "Términos y condiciones · Mesa Match", alternates: { canonical: "/terminos" } };

export default function Terminos() {
  return (
    <PaginaLegal titulo="Términos y condiciones">
      <p>Al crear una cuenta en Mesa Match aceptás estos términos. Mesa Match es un servicio de EMUNÁ (Buenos Aires, Argentina) para que locales gastronómicos tomen pedidos en mesa y gestionen su operación.</p>

      <h2>El servicio</h2>
      <p>Incluye carta por QR, comandas en barra o cocina, mapa de mesas y reportes, y, según el plan, herramientas de caja y administración. Lo mejoramos de forma continua, por lo que algunas funciones pueden cambiar.</p>

      <h2>Prueba gratis y planes</h2>
      <ul>
        <li>La prueba dura {DIAS_PRUEBA_BASE} días, es gratis y no pide tarjeta.</li>
        <li>Al terminar, podés elegir un plan: Básico ({precio(PRECIOS_BASE.basico)} por mes) o Premium ({precio(PRECIOS_BASE.premium)} por mes). Los precios pueden actualizarse; te avisamos antes de que el cambio te alcance.</li>
        <li>El cobro es mensual a través de Mercado Pago, sin permanencia: podés cancelar cuando quieras y el servicio sigue hasta el final del período pagado.</li>
      </ul>

      <h2>Tu cuenta</h2>
      <p>Sos responsable de mantener tu contraseña en reserva y de la información que cargás (carta, precios, empleados, etc.). Tenés que tener la facultad de usar los datos y las imágenes que subas.</p>

      <h2>Uso permitido</h2>
      <p>No podés usar Mesa Match para actividades ilegales, para intentar acceder a datos de otros locales, ni para interferir con el funcionamiento del servicio. Podemos suspender cuentas que incumplan estos términos.</p>

      <h2>Disponibilidad y responsabilidad</h2>
      <p>Hacemos lo posible para que el servicio funcione sin interrupciones, pero no garantizamos que esté libre de fallas. Recomendamos tener un plan alternativo para tomar pedidos si el servicio no estuviera disponible. En la medida que lo permita la ley, nuestra responsabilidad se limita a lo abonado por el servicio en los últimos tres meses.</p>

      <h2>Datos personales</h2>
      <p>El tratamiento de datos personales se rige por nuestra <Link href="/privacidad">política de privacidad</Link>.</p>

      <h2>Ley aplicable</h2>
      <p>Estos términos se rigen por las leyes de la República Argentina. Cualquier controversia se somete a los tribunales ordinarios de la Ciudad Autónoma de Buenos Aires.</p>
    </PaginaLegal>
  );
}
