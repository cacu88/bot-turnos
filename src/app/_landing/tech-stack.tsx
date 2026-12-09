import { CARD, REPO_URL } from "./links";

// Para clientes técnicos (ej: Upwork): cómo está hecho, en 4 líneas.
const STACK = [
  [
    "IA con herramientas",
    "Gemini consulta la agenda real; nunca inventa horarios.",
  ],
  [
    "WhatsApp y Telegram",
    "API oficial de Meta y de Telegram; el mismo núcleo atiende los dos canales.",
  ],
  [
    "Next.js + Vercel + Turso",
    "Webhooks que responden al instante; cada mensaje se procesa una sola vez.",
  ],
  ["Seguro", "Límite de mensajes por cliente y panel con contraseña."],
] as const;

export function TechStack() {
  return (
    <div className={`${CARD} flex flex-col gap-3 p-5 sm:gap-4 sm:p-6`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold">Cómo está hecho</h2>
        <a
          href={REPO_URL}
          className="text-sm font-medium text-sky-700 hover:underline dark:text-sky-400"
        >
          Ver el código →
        </a>
      </div>
      <dl className="grid gap-3 sm:grid-cols-2">
        {STACK.map(([title, text]) => (
          <div key={title}>
            <dt className="text-sm font-semibold">{title}</dt>
            <dd className="text-sm text-zinc-600 dark:text-zinc-400">{text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
