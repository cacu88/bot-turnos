import { CARD } from "./links";

// Hechos del producto (no métricas inventadas).
const FACTS = [
  ["⚡", "Responde al instante, 24/7"],
  ["✅", "Reserva solo con un toque del cliente"],
  ["⏰", "Recordatorio automático el día anterior"],
  ["💬", "Telegram hoy, WhatsApp también"],
] as const;

export function FactStrip() {
  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {FACTS.map(([icon, text]) => (
        <li
          key={text}
          className={`${CARD} flex items-center gap-3 px-4 py-3 text-sm font-medium`}
        >
          <span className="text-xl" aria-hidden>
            {icon}
          </span>
          {text}
        </li>
      ))}
    </ul>
  );
}
