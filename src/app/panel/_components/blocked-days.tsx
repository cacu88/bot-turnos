import { formatUy, uyTime } from "@/lib/schedule";
import { unblockDayAction } from "../actions";
import { BlockDayForm, DemoAware } from "../client";

// Feriados y vacaciones: formulario para bloquear un día y la lista de los ya bloqueados.
export function BlockedDays({
  today,
  blocked,
  demo,
}: {
  today: string;
  blocked: { date: string; reason: string | null }[];
  demo: boolean;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Días bloqueados</h2>
      <p className="text-sm text-zinc-500">
        Feriados o vacaciones: el bot no ofrece horarios esos días.
      </p>
      <BlockDayForm minDate={today} demo={demo} />
      {blocked.length > 0 && (
        <ul className="flex flex-col gap-1">
          {blocked.map((b) => (
            <li
              key={b.date}
              className="flex items-center justify-between rounded-lg bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-900"
            >
              <span className="first-letter:uppercase">
                {formatUy(uyTime(b.date, "12:00")!).long}
                {b.reason && (
                  <span className="text-zinc-500"> · {b.reason}</span>
                )}
              </span>
              <form action={demo ? undefined : unblockDayAction}>
                <input type="hidden" name="date" value={b.date} />
                <DemoAware
                  demo={demo}
                  className="text-zinc-500 hover:underline"
                >
                  Desbloquear
                </DemoAware>
              </form>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
