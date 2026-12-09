import Link from "next/link";
import { addDays } from "@/lib/agenda";
import { formatUy, uyTime } from "@/lib/schedule";

const ARROW = "rounded-lg px-3 py-1 hover:bg-zinc-100 dark:hover:bg-zinc-800";

// ← Miércoles, 9 de diciembre →  (y "Volver a hoy" si no es hoy).
export function DayNav({
  base,
  day,
  today,
}: {
  base: string;
  day: string;
  today: string;
}) {
  const label = formatUy(uyTime(day, "12:00")!).long;
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`${base}?dia=${addDays(day, -1)}`}
          className={ARROW}
          aria-label="Día anterior"
        >
          ←
        </Link>
        <h2 className="text-center text-lg font-semibold first-letter:uppercase">
          {day === today ? `Hoy, ${label}` : label}
        </h2>
        <Link
          href={`${base}?dia=${addDays(day, 1)}`}
          className={ARROW}
          aria-label="Día siguiente"
        >
          →
        </Link>
      </div>
      {day !== today && (
        <Link
          href={base}
          className="self-center rounded-full border border-zinc-300 px-3 py-1 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
        >
          Volver a hoy
        </Link>
      )}
    </>
  );
}
