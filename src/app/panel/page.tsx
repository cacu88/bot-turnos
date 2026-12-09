import type { Metadata } from "next";
import { Suspense } from "react";
import { blockedDay, dayAgenda, isValidDate, upcomingBlockedDays, weekSummary } from "@/lib/agenda";
import { business } from "@/lib/business";
import { formatUy } from "@/lib/schedule";
import { logout } from "./actions";
import { AgendaView } from "./agenda-view";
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
  const [agenda, week, blocked, blockedToday] = await Promise.all([dayAgenda(day), weekSummary(today), upcomingBlockedDays(today), blockedDay(day)]);
  const code = (await searchParams).aviso;
  return { now, today, day, agenda, week, blocked, blockedToday, notice: typeof code === "string" ? NOTICES[code] : undefined };
}

// Resultado de cancelar (viene como código en la URL: no se muestra texto que venga de afuera).
const NOTICES: Record<string, { text: string; ok: boolean }> = {
  cancelado: { text: "Turno cancelado. Se le avisó al cliente por Telegram.", ok: true },
  "sin-aviso": { text: "Turno cancelado, pero no se le pudo avisar al cliente por Telegram: avisale vos.", ok: false },
  "no-cancelado": { text: "No se canceló: el turno ya estaba cancelado o ya empezó.", ok: false },
  confirmado: { text: "Turno marcado como confirmado.", ok: true },
  "no-confirmado": { text: "No se pudo confirmar: el turno ya estaba confirmado, cancelado o ya empezó.", ok: false },
};

async function Panel({ searchParams }: { searchParams: PageProps<"/panel">["searchParams"] }) {
  return <AgendaView {...await loadPanel(searchParams)} />;
}
