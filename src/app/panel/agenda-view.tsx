import type { AgendaItem, DayCard } from "@/lib/agenda";
import { AppointmentRow } from "./_components/appointment-row";
import { BlockedDays } from "./_components/blocked-days";
import { DayNav } from "./_components/day-nav";
import { DayNotices } from "./_components/day-notices";
import { DayStats } from "./_components/day-stats";
import { WeekStrip } from "./_components/week-strip";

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
export function AgendaView({
  now,
  today,
  day,
  agenda,
  week,
  blocked,
  blockedToday,
  notice,
  demo = false,
}: AgendaData & { demo?: boolean }) {
  const base = demo ? "/panel/demo" : "/panel";
  return (
    <>
      <section className="flex flex-col gap-3">
        <DayNav base={base} day={day} today={today} />
        <DayStats agenda={agenda} />
        <DayNotices
          notice={notice}
          blockedToday={blockedToday}
          hasAppointments={agenda.length > 0}
        />
        {agenda.length === 0 ? (
          <p className="text-zinc-500">Sin turnos.</p>
        ) : (
          <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {agenda.map((a) => (
              <AppointmentRow
                key={a.id}
                appointment={a}
                day={day}
                now={now}
                demo={demo}
              />
            ))}
          </ul>
        )}
      </section>
      <WeekStrip base={base} week={week} day={day} />
      <BlockedDays today={today} blocked={blocked} demo={demo} />
    </>
  );
}
