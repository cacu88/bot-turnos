import { SectionHeading } from "./section-heading";

const STEPS = [
  {
    title: "El cliente escribe cuando quiere",
    text: "Pregunta como le sale: “mañana de tardecita”, “para mi hijo”, “¿cuánto sale la barba?”. El bot entiende y contesta precios, horarios y dirección.",
    tags: ["Lenguaje natural", "24/7"],
  },
  {
    title: "Elige un horario libre y confirma",
    text: "Solo ofrece horarios libres reales y nunca reserva dos turnos a la misma hora. El turno se guarda recién cuando el cliente toca ✅.",
    tags: ["Sin superposiciones", "Sin reservas por error"],
  },
  {
    title: "Vos lo ves y el bot hace el seguimiento",
    text: "Te avisa de cada turno nuevo, el día anterior le pide al cliente que confirme y todo queda en tu panel.",
    tags: ["Aviso al dueño", "Menos faltazos"],
  },
] as const;

// En el celular es una lista con línea al costado; en la compu, 3 tarjetas.
export function Steps() {
  return (
    <section className="flex flex-col gap-6 lg:gap-8">
      <SectionHeading
        eyebrow="Cómo funciona"
        title="De la consulta al turno, sin que intervengas"
      />
      <ol className="grid gap-6 lg:grid-cols-3 lg:gap-4">
        {STEPS.map((step, i) => (
          <Step key={step.title} number={i + 1} {...step} />
        ))}
      </ol>
    </section>
  );
}

function Step({
  number,
  title,
  text,
  tags,
}: {
  number: number;
  title: string;
  text: string;
  tags: readonly string[];
}) {
  return (
    <li className="flex flex-col gap-2 border-l-2 border-zinc-200 pl-4 lg:gap-3 lg:rounded-2xl lg:border lg:p-5 dark:border-zinc-800">
      <span className="hidden h-8 w-8 items-center justify-center rounded-full bg-zinc-900 text-sm font-semibold text-white lg:flex dark:bg-white dark:text-zinc-900">
        {number}
      </span>
      <h3 className="font-semibold">
        <span className="lg:hidden">{number}. </span>
        {title}
      </h3>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{text}</p>
      <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
        {tags.map((tag) => (
          <span
            key={tag}
            className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400"
          >
            {tag}
          </span>
        ))}
      </div>
    </li>
  );
}
