import { business } from "@/lib/business";

type ChatLine = {
  from: "client" | "bot" | "event";
  text: string;
  buttons?: string[];
};

// Conversación de ejemplo (como pasa de verdad en el bot).
const CHAT: ChatLine[] = [
  {
    from: "client",
    text: "Hola! Tenés algo mañana de tardecita para corte y barba?",
  },
  {
    from: "bot",
    text: "¡Hola! Mañana tengo libre a las 17:00, 17:30 y 18:00. ¿Cuál te queda mejor?",
  },
  { from: "client", text: "17:30. Es para mi hijo, Tomás" },
  {
    from: "bot",
    text: "Te reservo esto:\n✂️ Corte y barba ($U 650)\n📅 Mañana a las 17:30\n👤 Tomás\n\n¿Lo confirmo?",
    buttons: ["✅ Reservar", "✏️ Cambiar"],
  },
  { from: "event", text: "El cliente tocó ✅ Reservar" },
  {
    from: "bot",
    text: "¡Listo! Te espero mañana a las 17:30. El día anterior te mando un recordatorio.",
  },
];

export function ChatMockup() {
  return (
    <figure
      aria-label="Conversación de ejemplo con el bot"
      className="w-full max-w-md rounded-3xl border border-zinc-200 bg-zinc-50 p-4 shadow-lg shadow-zinc-200/60 dark:border-zinc-800 dark:bg-zinc-950 dark:shadow-none"
    >
      <figcaption className="mb-3 flex items-center gap-3 border-b border-zinc-200 pb-3 dark:border-zinc-800">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-600 text-white">
          ✂️
        </span>
        <span className="flex flex-col">
          <span className="text-sm font-semibold">{business.name}</span>
          <span className="text-xs text-zinc-500">
            bot · responde al instante
          </span>
        </span>
      </figcaption>
      <ol className="flex flex-col gap-1.5 text-sm leading-snug">
        {CHAT.map((line, i) => (
          <ChatItem key={i} line={line} />
        ))}
      </ol>
    </figure>
  );
}

function ChatItem({ line }: { line: ChatLine }) {
  if (line.from === "event") {
    return (
      <li className="my-0.5 self-center rounded-full bg-zinc-200 px-3 py-0.5 text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
        {line.text}
      </li>
    );
  }
  const fromClient = line.from === "client";
  return (
    <li
      className={`flex flex-col gap-1 ${fromClient ? "items-end" : "items-start"}`}
    >
      <p
        className={`max-w-[85%] rounded-2xl px-3 py-1.5 whitespace-pre-line ${fromClient ? "rounded-br-sm bg-sky-600 text-white" : "rounded-bl-sm bg-white shadow-sm dark:bg-zinc-800"}`}
      >
        {line.text}
      </p>
      {line.buttons && (
        <div className="flex w-[85%] gap-1">
          {line.buttons.map((b) => (
            <span
              key={b}
              className="flex-1 rounded-lg bg-white py-1 text-center text-xs font-medium text-sky-700 shadow-sm dark:bg-zinc-800 dark:text-sky-300"
            >
              {b}
            </span>
          ))}
        </div>
      )}
    </li>
  );
}
