import type { Metadata, Viewport } from "next";
// Fuentes incluidas en la app (no se descargan de Google al compilar).
import "@fontsource/lilita-one";
import "@fontsource-variable/nunito";
import "./globals.css";
import { Medicion } from "@/components/Medicion";

const titulo = "Mesa Match · pedidos en mesa para gastronomía";
const descripcion =
  "Pedidos por QR, comandas en barra o cocina y reportes para heladerías, cafeterías, restaurantes, bares, pizzerías, hamburgueserías y brunch.";

export const metadata: Metadata = {
  metadataBase: new URL("https://mesamatch.com"),
  title: titulo,
  description: descripcion,
  // Vista previa al compartir el link (WhatsApp, Instagram, Facebook, etc.).
  openGraph: { title: titulo, description: descripcion, siteName: "Mesa Match", locale: "es_AR", type: "website", url: "/" },
  twitter: { card: "summary", title: titulo, description: descripcion },
  // Verificación del dominio en el portfolio de Meta de Mesa Match.
  other: { "facebook-domain-verification": "lf0iz32r5g0w3bl4faynqo4zj4zp5o" },
};

export const viewport: Viewport = { themeColor: "#faf7f6", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-AR">
      <body className="font-sans antialiased">
        <Medicion />
        {children}
      </body>
    </html>
  );
}
