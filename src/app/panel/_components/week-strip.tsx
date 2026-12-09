import Link from "next/link";
import type { DayCard } from "@/lib/agenda";

// Los próximos 7 días: cuántos turnos tiene cada uno (o si está cerrado/bloqueado).
export function WeekStrip({
  base,
  week,
  day,
}: {
  base: string;
  week: DayCard[];
  day: string;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">Próximos 7 días</h2>
      <ul className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {week.map((d) => (
          <li key={d.date}>
            <WeekDay base={base} card={d} selected={d.date === day} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function WeekDay({
  base,
  card: d,
  selected,
}: {
  base: string;
  card: DayCard;
  selected: boolean;
}) {
  const closed = d.closed && d.count === 0;
  const status = `${d.blocked ? "🚫 " : ""}${closed ? "Cerrado" : `${d.count} turno${d.count === 1 ? "" : "s"}`}`;
  return (
    <Link
      href={`${base}?dia=${d.date}`}
      aria-label={`${d.label}: ${status}`}
      className={`flex h-full flex-col items-center rounded-xl border px-1 py-2 text-center hover:bg-zinc-50 dark:hover:bg-zinc-900 ${selected ? "border-zinc-900 dark:border-white" : "border-zinc-200 dark:border-zinc-800"} ${closed ? "opacity-50" : ""}`}
    >
      <span className="text-xs text-zinc-500 uppercase">{d.weekday}</span>
      <span className="text-lg font-semibold tabular-nums">{d.dayNumber}</span>
      <span className="text-xs text-zinc-500">{status}</span>
    </Link>
  );
}
