import Link from "next/link";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { business } from "@/lib/business";
import { CARD } from "./links";

// Datos fijos de la vista previa (el panel de ejemplo completo está en /panel/demo).
const APPOINTMENTS = [
  ["10:00", "Martín", "Corte de pelo", 450, true],
  ["11:00", "Lucía", "Arreglo de barba", 300, true],
  ["12:30", "Santiago", "Corte y barba", 650, false],
  ["15:00", "Camila", "Corte de pelo", 450, true],
] as const;
const WEEK = [
  ["MAR", "5"],
  ["MIÉ", "6"],
  ["JUE", "3"],
  ["VIE", "4"],
  ["SÁB", "7"],
  ["DOM", "—"],
  ["LUN", "—"],
] as const;

// Una "ventana" con el panel en miniatura. Toda la tarjeta lleva al panel de ejemplo.
export function PanelPreview() {
  return (
    <Link
      href="/panel/demo"
      aria-label="Vista previa del panel del dueño"
      className={`${CARD} group overflow-hidden bg-white shadow-lg shadow-zinc-200/60 transition hover:-translate-y-0.5 lg:col-span-7 dark:bg-zinc-950 dark:shadow-none`}
    >
      <div className="flex items-center gap-1.5 border-b border-zinc-200 bg-zinc-50 px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
        {["bg-red-400", "bg-amber-400", "bg-green-400"].map((c) => (
          <span key={c} className={`h-2.5 w-2.5 rounded-full ${c}`} />
        ))}
        <span className="ml-3 text-xs text-zinc-500">
          Panel del dueño · {business.name}
        </span>
      </div>
      <div className="flex flex-col gap-4 p-4 sm:p-5" aria-hidden>
        <p className="text-center font-semibold">Hoy</p>
        <dl className="grid grid-cols-3 gap-2 text-center">
          <StatCard compact label="Turnos" value="4" />
          <StatCard compact label="Confirmados" value="3/4" />
          <StatCard compact highlight label="Facturación" value="$U 1.850" />
        </dl>
        <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 text-sm dark:divide-zinc-800 dark:border-zinc-800">
          {APPOINTMENTS.map(([time, name, service, price, confirmed]) => (
            <li key={time} className="flex items-center gap-3 px-3 py-2.5">
              <span className="font-semibold tabular-nums">{time}</span>
              <span className="min-w-0 flex-1 truncate">
                {name}{" "}
                <span className="text-zinc-500">
                  · {service} · $U {price}
                </span>
              </span>
              <StatusBadge confirmed={confirmed} className="shrink-0" />
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-7 gap-1.5 text-center">
          {WEEK.map(([day, count], i) => (
            <div
              key={day}
              className={`rounded-lg border py-1.5 ${i === 0 ? "border-zinc-900 dark:border-white" : "border-zinc-200 dark:border-zinc-800"} ${count === "—" ? "opacity-40" : ""}`}
            >
              <p className="text-[10px] text-zinc-500">{day}</p>
              <p className="text-sm font-semibold">{count}</p>
            </div>
          ))}
        </div>
      </div>
    </Link>
  );
}
