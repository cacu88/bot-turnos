import { ButtonLink } from "@/components/ui/button-link";

// Cierre: invita a probar el bot (o a ver el panel, si Telegram no está configurado).
export function CtaBanner({ telegram }: { telegram?: string }) {
  return (
    <section className="flex flex-col items-start gap-4 rounded-3xl bg-zinc-900 p-8 text-white sm:flex-row sm:items-center sm:justify-between sm:p-10 dark:bg-zinc-100 dark:text-zinc-900">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-semibold">¿Querés uno para tu negocio?</h2>
        <p className="opacity-70">
          Probá cómo lo vivirían tus clientes: escribile al bot como si fueras
          uno.
        </p>
      </div>
      <ButtonLink
        href={telegram ?? "/panel/demo"}
        variant="inverse"
        className="shrink-0"
      >
        {telegram ? "Probalo en Telegram →" : "Ver el panel →"}
      </ButtonLink>
    </section>
  );
}
