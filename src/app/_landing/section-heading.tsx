// Título de sección con una línea chica arriba ("PARA EL DUEÑO", "CÓMO FUNCIONA").
export function SectionHeading({
  eyebrow,
  title,
}: {
  eyebrow: string;
  title: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold tracking-wide text-sky-700 uppercase dark:text-sky-400">
        {eyebrow}
      </p>
      <h2 className="text-3xl font-semibold tracking-tight">{title}</h2>
    </div>
  );
}
