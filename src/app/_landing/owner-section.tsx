import Link from "next/link";
import { PanelPreview } from "./panel-preview";
import { SectionHeading } from "./section-heading";

const BENEFITS = [
  "Turnos de hoy y de los próximos 7 días",
  "Quién confirmó y cuánto vas a facturar",
  "Confirmar o cancelar (el bot le avisa al cliente)",
  "Bloquear feriados y vacaciones",
];

export function OwnerSection() {
  return (
    <section className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
      <div className="flex flex-col gap-4 lg:col-span-5">
        <SectionHeading
          eyebrow="Para el dueño"
          title="Tu agenda, siempre al día"
        />
        <p className="text-zinc-600 dark:text-zinc-400">
          Desde el celular o la compu, sin instalar nada.
        </p>
        <ul className="flex flex-col gap-2 text-zinc-700 dark:text-zinc-300">
          {BENEFITS.map((text) => (
            <li key={text} className="flex gap-2">
              <span className="text-sky-600" aria-hidden>
                ✓
              </span>
              {text}
            </li>
          ))}
        </ul>
        <Link
          href="/panel/demo"
          className="mt-2 w-fit font-semibold text-sky-700 hover:underline dark:text-sky-400"
        >
          Abrir el panel de ejemplo →
        </Link>
      </div>
      <PanelPreview />
    </section>
  );
}
