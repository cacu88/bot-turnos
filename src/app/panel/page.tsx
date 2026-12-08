import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { addDays, dayAgenda, isValidDate, upcomingBlockedDays, weekSummary } from "@/lib/agenda";
import { business } from "@/lib/business";
import { formatUy, uyTime } from "@/lib/schedule";
import { logout, unblockDayAction } from "./actions";
import { BlockDayForm, CancelForm } from "./client";
import { requireOwner } from "./session";

export const metadata: Metadata = { title: "Panel del dueño", robots: { index: false } };

// El encabezado se arma de antemano; lo que depende del login y de la base
// llega después (dentro de Suspense), en cada visita.
export default function PanelPage({ searchParams }: PageProps<"/panel">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">✂️ {business.name}</h1>
        <form action={logout}>
          <button className="text-sm text-zinc-500 hover:underline">Salir</button>
        </form>
      </header>
      <Suspense fallback={<p className="text-zinc-500">Cargando agenda…</p>}>
        <Panel searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// Todo lo que muestra el panel, leído en el momento (después de verificar el login).
async function loadPanel(searchParams: PageProps<"/panel">["searchParams"]) {
  await requireOwner();
  const now = Date.now();
  const today = formatUy(now).date;
  const requested = (await searchParams).dia;
  const day = typeof requested === "string" && isValidDate(requested) ? requested : today;
  const [agenda, week, blocked] = await Promise.all([dayAgenda(day), weekSummary(today), upcomingBlockedDays(today)]);
  return { now, today, day, agenda, week, blocked };
}

async function Panel({ searchParams }: { searchParams: PageProps<"/panel">["searchParams"] }) {
  const { now, today, day, agenda, week, blocked } = await loadPanel(searchParams);
  const blockedToday = blocked.find((b) => b.date === day);
  const dayLabel = formatUy(uyTime(day, "12:00")!).long;

  return (
    <>
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <Link href={`/panel?dia=${addDays(day, -1)}`} className="rounded-lg px-3 py-1 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Día anterior">
            ←
          </Link>
          <h2 className="text-center text-lg font-semibold first-letter:uppercase">
            {day === today ? `Hoy, ${dayLabel}` : dayLabel}
          </h2>
          <Link href={`/panel?dia=${addDays(day, 1)}`} className="rounded-lg px-3 py-1 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Día siguiente">
            →
          </Link>
        </div>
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
              <li key={a.id} className="flex items-center gap-3 px-4 py-3">
                <span className="font-mono text-lg tabular-nums">{a.time}</span>
                <div className="flex-1">
                  <p className="font-medium">{a.customerName}</p>
                  <p className="text-sm text-zinc-500">
                    {a.service} · {a.confirmed ? "✅ confirmó" : "sin confirmar"}
                  </p>
                </div>
                {a.startsAt > now && <CancelForm id={a.id} label={`${a.customerName} a las ${a.time}`} />}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Próximos 7 días</h2>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {week.map((d) => (
            <li key={d.date}>
              <Link
                href={`/panel?dia=${d.date}`}
                className={`flex flex-col rounded-lg border px-3 py-2 text-sm hover:bg-zinc-50 dark:hover:bg-zinc-900 ${d.date === day ? "border-zinc-900 dark:border-white" : "border-zinc-200 dark:border-zinc-800"}`}
              >
                <span className="first-letter:uppercase">{d.label}</span>
                <span className="text-zinc-500">{d.blocked ? "🚫 bloqueado" : `${d.count} turno${d.count === 1 ? "" : "s"}`}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">Días bloqueados</h2>
        <p className="text-sm text-zinc-500">Feriados o vacaciones: el bot no ofrece horarios esos días.</p>
        <BlockDayForm minDate={today} />
        {blocked.length > 0 && (
          <ul className="flex flex-col gap-1">
            {blocked.map((b) => (
              <li key={b.date} className="flex items-center justify-between rounded-lg bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-900">
                <span className="first-letter:uppercase">
                  {formatUy(uyTime(b.date, "12:00")!).long}
                  {b.reason && <span className="text-zinc-500"> · {b.reason}</span>}
                </span>
                <form action={unblockDayAction}>
                  <input type="hidden" name="date" value={b.date} />
                  <button className="text-zinc-500 hover:underline">Desbloquear</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
