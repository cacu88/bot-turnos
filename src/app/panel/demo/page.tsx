import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { isValidDate } from "@/lib/agenda";
import { business } from "@/lib/business";
import { demoAgenda, demoBlockedDays, demoNow, demoWeek } from "@/lib/demo";
import { formatUy } from "@/lib/schedule";
import { AgendaView } from "../agenda-view";

export const metadata: Metadata = {
  title: "Panel de ejemplo · Bot de turnos con IA",
  description: "Así ve el dueño su agenda: turnos del día, confirmaciones, facturación y días bloqueados.",
};

// Panel de ejemplo: datos inventados, sin login y sin tocar la base.
export default function DemoPanelPage({ searchParams }: PageProps<"/panel/demo">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 p-6">
      <div className="flex flex-col gap-2 rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-900 sm:flex-row sm:items-center sm:justify-between dark:bg-sky-950 dark:text-sky-100">
        <p>👀 Panel de ejemplo con datos inventados. Los botones no guardan cambios.</p>
        <Link href="/" className="shrink-0 font-medium underline">
          ← Volver al sitio
        </Link>
      </div>
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">✂️ {business.name}</h1>
        <span className="text-sm text-zinc-500">Demo</span>
      </header>
      <Suspense fallback={<p className="text-zinc-500">Cargando agenda…</p>}>
        <DemoPanel searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function loadDemo(searchParams: PageProps<"/panel/demo">["searchParams"]) {
  await connection();
  const today = formatUy(Date.now()).date;
  const now = demoNow(today);
  const requested = (await searchParams).dia;
  const day = typeof requested === "string" && isValidDate(requested) ? requested : today;
  const blocked = demoBlockedDays(today);
  return { now, today, day, agenda: demoAgenda(day, today), week: demoWeek(today), blocked, blockedToday: blocked.find((b) => b.date === day) };
}

async function DemoPanel({ searchParams }: { searchParams: PageProps<"/panel/demo">["searchParams"] }) {
  return <AgendaView demo {...await loadDemo(searchParams)} />;
}
