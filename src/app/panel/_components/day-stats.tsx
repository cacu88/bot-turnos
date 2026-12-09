import { StatCard } from "@/components/ui/stat-card";
import { dayStats, type AgendaItem } from "@/lib/agenda";

export function DayStats({ agenda }: { agenda: AgendaItem[] }) {
  const { total, confirmed, revenue } = dayStats(agenda);
  return (
    <dl className="grid grid-cols-3 gap-2 text-center">
      <StatCard label="Turnos" value={String(total)} />
      <StatCard label="Confirmados" value={`${confirmed}/${total}`} />
      <StatCard
        highlight
        label="Facturación estimada"
        value={`$U ${revenue.toLocaleString("es-UY")}`}
      />
    </dl>
  );
}
