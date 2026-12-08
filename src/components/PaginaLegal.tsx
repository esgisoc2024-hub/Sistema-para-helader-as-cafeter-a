import Link from "next/link";
import { INSTAGRAM } from "@/lib/medicion";
import { EMAIL_CONTACTO, ULTIMA_ACTUALIZACION } from "@/lib/contacto";

/** Marco común de las páginas legales (privacidad y términos): título, texto legible y pie con contacto. */
export function PaginaLegal({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-5 py-10 text-[15px] leading-relaxed text-[#2b211b]">
      <Link href="/" className="text-sm font-bold underline">← Volver a Mesa Match</Link>
      <h1 className="mt-6 text-3xl font-bold">{titulo}</h1>
      <p className="mt-1 text-sm text-black/55">Última actualización: {ULTIMA_ACTUALIZACION}</p>
      <div className="mt-8 space-y-6 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_a]:underline">{children}</div>
      <p className="mt-12 border-t border-black/10 pt-4 text-sm text-black/60">
        ¿Dudas? Escribinos a <a href={`mailto:${EMAIL_CONTACTO}`}>{EMAIL_CONTACTO}</a> o por <a href={INSTAGRAM} target="_blank" rel="noopener noreferrer">Instagram</a>.
      </p>
    </main>
  );
}
