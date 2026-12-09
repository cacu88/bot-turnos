import Link from "next/link";
import type { AgendaItem, DayCard } from "@/lib/agenda";
import { addDays, dayStats } from "@/lib/agenda";
import { formatUy, uyTime } from "@/lib/schedule";
import { cancelAppointment, confirmAppointment, unblockDayAction } from "./actions";
import { BlockDayForm, ConfirmButton, DemoAware } from "./client";

export type AgendaData = {
  now: number;
  today: string;
  day: string;
  agenda: AgendaItem[];
  week: DayCard[];
  blocked: { date: string; reason: string | null }[];
  blockedToday: { reason: string | null } | undefined | null;
  notice?: { text: string; ok: boolean };
};

// Lo que se ve del panel. La usan el panel real (/panel) y el de ejemplo
// (/panel/demo, datos inventados: los botones no mandan nada).
export function AgendaView({ now, today, day, agenda, week, blocked, blockedToday, notice, demo = false }: AgendaData & { demo?: boolean }) {
  const base = demo ? "/panel/demo" : "/panel";
  const dayLabel = formatUy(uyTime(day, "12:00")!).long;
  const stats = dayStats(agenda);

  return (
    <>
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <Link href={`${base}?dia=${addDays(day, -1)}`} className="rounded-lg px-3 py-1 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Día anterior">
            ←
          </Link>
          <h2 className="text-center text-lg font-semibold first-letter:uppercase">
            {day === today ? `Hoy, ${dayLabel}` : dayLabel}
          </h2>
          <Link href={`${base}?dia=${addDays(day, 1)}`} className="rounded-lg px-3 py-1 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Día siguiente">
            →
          </Link>
        </div>
        {day !== today && (
          <Link href={base} className="self-center rounded-full border border-zinc-300 px-3 py-1 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">
            Volver a hoy
          </Link>
        )}
        <dl className="grid grid-cols-3 gap-2 text-center">
          {[
            ["Turnos", String(stats.total), false],
            ["Confirmados", `${stats.confirmed}/${stats.total}`, false],
            ["Facturación estimada", `$U ${stats.revenue.toLocaleString("es-UY")}`, true],
          ].map(([label, value, main]) => (
            <div
              key={String(label)}
              className={`flex flex-col-reverse justify-center gap-1 rounded-xl px-2 py-3 ${main ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" : "bg-zinc-100 dark:bg-zinc-900"}`}
            >
              <dt className={`text-xs leading-tight ${main ? "opacity-70" : "text-zinc-500"}`}>{label}</dt>
              <dd className="text-xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {notice && (
          <p
            role="status"
            className={`rounded-lg px-3 py-2 text-sm ${notice.ok ? "bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-200" : "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200"}`}
          >
            {notice.text}
          </p>
        )}
        {blockedToday && (
          <p className="rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            🚫 Día bloqueado{blockedToday.reason ? `: ${blockedToday.reason}` : ""}.
            {agenda.length > 0 && " Hay turnos reservados igual: cancelalos si no vas a atender."}
          </p>
        )}
        {agenda.length === 0 ? (
          <p className="text-zinc-500">Sin turnos.</p>
        ) : (
          <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {agenda.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-4 py-4">
                <span className="text-lg font-semibold tabular-nums">{a.time}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-medium">{a.customerName}</p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${a.confirmed ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300" : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"}`}
                    >
                      {a.confirmed ? "Confirmado" : "Sin confirmar"}
                    </span>
                  </div>
                  <p className="truncate text-sm text-zinc-500">
                    {a.service} · $U {a.price.toLocaleString("es-UY")}
                  </p>
                </div>
                {a.startsAt > now && (
                  <div className="flex shrink-0 flex-col items-stretch gap-1.5">
                  {!a.confirmed && (
                    <form action={demo ? undefined : confirmAppointment}>
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="day" value={day} />
                      <DemoAware demo={demo} className="w-full rounded-lg bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200">
                        Confirmar
                      </DemoAware>
                    </form>
                  )}
                  <form action={demo ? undefined : cancelAppointment}>
                    <input type="hidden" name="id" value={a.id} />
                    <input type="hidden" name="day" value={day} />
                    <ConfirmButton
                      demo={demo}
                      message={`¿Cancelar el turno de ${a.customerName} a las ${a.time}? Se le avisa por Telegram.`}
                      className="w-full rounded-lg border border-zinc-300 px-3 py-1.5 text-sm text-zinc-600 hover:border-red-300 hover:text-red-600 dark:border-zinc-700 dark:text-zinc-300"
                    >
                      Cancelar
                    </ConfirmButton>
                  </form>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Próximos 7 días</h2>
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-7">
          {week.map((d) => {
            const status = `${d.blocked ? "🚫 " : ""}${d.closed && d.count === 0 ? "Cerrado" : `${d.count} turno${d.count === 1 ? "" : "s"}`}`;
            return (
            <li key={d.date}>
              <Link
                href={`${base}?dia=${d.date}`}
                aria-label={`${d.label}: ${status}`}
                className={`flex h-full flex-col items-center rounded-xl border px-1 py-2 text-center hover:bg-zinc-50 dark:hover:bg-zinc-900 ${d.date === day ? "border-zinc-900 dark:border-white" : "border-zinc-200 dark:border-zinc-800"} ${d.closed && d.count === 0 ? "opacity-50" : ""}`}
              >
                <span className="text-xs uppercase text-zinc-500">{d.weekday}</span>
                <span className="text-lg font-semibold tabular-nums">{d.dayNumber}</span>
                <span className="text-xs text-zinc-500">{status}</span>
              </Link>
            </li>
            );
          })}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Días bloqueados</h2>
        <p className="text-sm text-zinc-500">Feriados o vacaciones: el bot no ofrece horarios esos días.</p>
        <BlockDayForm minDate={today} demo={demo} />
        {blocked.length > 0 && (
          <ul className="flex flex-col gap-1">
            {blocked.map((b) => (
              <li key={b.date} className="flex items-center justify-between rounded-lg bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-900">
                <span className="first-letter:uppercase">
                  {formatUy(uyTime(b.date, "12:00")!).long}
                  {b.reason && <span className="text-zinc-500"> · {b.reason}</span>}
                </span>
                <form action={demo ? undefined : unblockDayAction}>
                  <input type="hidden" name="date" value={b.date} />
                  <DemoAware demo={demo} className="text-zinc-500 hover:underline">Desbloquear</DemoAware>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
