// Tarjeta con un número y su etiqueta (Turnos, Confirmados, Facturación).
// highlight: la principal, en color invertido. compact: versión chica (vista previa de la landing).
export function StatCard({
  label,
  value,
  highlight = false,
  compact = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex flex-col-reverse justify-center rounded-xl px-2 ${compact ? "py-2.5" : "gap-1 py-3"} ${highlight ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" : "bg-zinc-100 dark:bg-zinc-900"}`}
    >
      <dt
        className={`text-xs leading-tight ${highlight ? "opacity-70" : "text-zinc-500"}`}
      >
        {label}
      </dt>
      <dd
        className={`font-semibold tabular-nums ${compact ? "text-lg" : "text-xl"}`}
      >
        {value}
      </dd>
    </div>
  );
}
