import Link from "next/link";
import { business } from "@/lib/business";

const REPO = "https://github.com/cacu88/bot-turnos";

// Conversación de ejemplo (como pasa de verdad en el bot).
const CHAT: {
  from: "client" | "bot" | "event";
  text: string;
  buttons?: string[];
}[] = [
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

const FEATURES = [
  [
    "💬",
    "Habla como una persona",
    "Entiende “mañana de tardecita” o “para mi hijo”. Responde precios, horarios y dirección.",
  ],
  [
    "📅",
    "Agenda sin superposiciones",
    "Ofrece solo horarios libres reales y nunca reserva dos turnos a la misma hora.",
  ],
  [
    "✅",
    "Confirmación con un toque",
    "La IA propone, el cliente confirma con un botón. Nada se reserva por error.",
  ],
  [
    "⏰",
    "Recordatorios automáticos",
    "El día anterior le escribe al cliente para que confirme o cancele. Menos faltazos.",
  ],
  [
    "📊",
    "Panel del dueño",
    "Turnos del día, confirmados, facturación estimada, cancelar y bloquear feriados.",
  ],
  [
    "🛡️",
    "Seguro y sin sorpresas",
    "Sin turnos duplicados ni spam: límite de mensajes por cliente y panel con contraseña.",
  ],
] as const;

const STEPS = [
  [
    "1",
    "El cliente escribe",
    "Por Telegram, a cualquier hora. El bot responde al instante.",
  ],
  [
    "2",
    "Elige y confirma",
    "El bot ofrece horarios libres y reserva cuando el cliente toca ✅.",
  ],
  [
    "3",
    "Vos lo ves en el panel",
    "Te llega un aviso y el turno aparece en tu agenda.",
  ],
] as const;

export default function Home() {
  const username = process.env.TELEGRAM_BOT_USERNAME;
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-20 px-6 py-12 sm:py-20">
      <section className="grid items-center gap-12 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <p className="w-fit rounded-full bg-zinc-100 px-3 py-1 text-sm text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300">
            Asistente de turnos con IA
          </p>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            Tus clientes reservan solos, las 24 horas.
          </h1>
          <p className="text-lg text-zinc-600 dark:text-zinc-300">
            Un bot que contesta consultas, ofrece horarios libres y agenda
            turnos por chat. Vos solo mirás la agenda.
          </p>
          <div className="flex flex-wrap gap-3">
            {username && (
              <a
                href={`https://t.me/${username}`}
                className="rounded-xl bg-sky-600 px-5 py-3 font-semibold text-white hover:bg-sky-500"
              >
                Probalo en Telegram →
              </a>
            )}
            <Link
              href="/panel/demo"
              className="rounded-xl border border-zinc-300 px-5 py-3 font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
            >
              Ver panel de ejemplo
            </Link>
          </div>
          <p className="text-sm text-zinc-500">
            Demo con un negocio ficticio:{" "}
            <strong className="font-medium">{business.name}</strong>. Los turnos
            no son reales. La demo usa Telegram; el mismo asistente se puede
            conectar a WhatsApp.
          </p>
        </div>

        <figure
          aria-label="Conversación de ejemplo con el bot"
          className="mx-auto w-full max-w-sm rounded-3xl border border-zinc-200 bg-zinc-50 p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950"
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
          <ol className="flex flex-col gap-2 text-sm">
            {CHAT.map((m, i) =>
              m.from === "event" ? (
                <li
                  key={i}
                  className="self-center rounded-full bg-zinc-200 px-3 py-0.5 text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                >
                  {m.text}
                </li>
              ) : (
                <li
                  key={i}
                  className={`flex flex-col gap-1 ${m.from === "client" ? "items-end" : "items-start"}`}
                >
                  <p
                    className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3 py-2 ${m.from === "client" ? "rounded-br-sm bg-sky-600 text-white" : "rounded-bl-sm bg-white shadow-sm dark:bg-zinc-800"}`}
                  >
                    {m.text}
                  </p>
                  {m.buttons && (
                    <div className="flex w-[85%] gap-1">
                      {m.buttons.map((b) => (
                        <span
                          key={b}
                          className="flex-1 rounded-lg bg-white py-1.5 text-center text-xs font-medium text-sky-700 shadow-sm dark:bg-zinc-800 dark:text-sky-300"
                        >
                          {b}
                        </span>
                      ))}
                    </div>
                  )}
                </li>
              ),
            )}
          </ol>
        </figure>
      </section>

      <section className="flex flex-col gap-8">
        <h2 className="text-2xl font-semibold">Qué hace</h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(([icon, title, text]) => (
            <li
              key={title}
              className="flex flex-col gap-2 rounded-2xl border border-zinc-200 p-5 dark:border-zinc-800"
            >
              <span className="text-2xl" aria-hidden>
                {icon}
              </span>
              <h3 className="font-semibold">{title}</h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-8">
        <h2 className="text-2xl font-semibold">Cómo funciona</h2>
        <ol className="grid gap-6 sm:grid-cols-3">
          {STEPS.map(([n, title, text]) => (
            <li key={n} className="flex gap-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-900 font-semibold text-white dark:bg-white dark:text-zinc-900">
                {n}
              </span>
              <div className="flex flex-col gap-1">
                <h3 className="font-semibold">{title}</h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  {text}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col items-start gap-4 rounded-3xl bg-zinc-900 p-8 text-white sm:flex-row sm:items-center sm:justify-between dark:bg-zinc-100 dark:text-zinc-900">
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-semibold">
            ¿Querés uno para tu negocio?
          </h2>
          <p className="opacity-70">
            Se adapta a peluquerías, consultorios, estudios y cualquier negocio
            con agenda.
          </p>
        </div>
        {username ? (
          <a
            href={`https://t.me/${username}`}
            className="shrink-0 rounded-xl bg-white px-5 py-3 font-semibold text-zinc-900 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-white dark:hover:bg-zinc-700"
          >
            Probalo en Telegram →
          </a>
        ) : (
          <Link
            href="/panel/demo"
            className="shrink-0 rounded-xl bg-white px-5 py-3 font-semibold text-zinc-900 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-white dark:hover:bg-zinc-700"
          >
            Ver el panel →
          </Link>
        )}
      </section>

      <footer className="flex flex-col gap-3 border-t border-zinc-200 pt-6 text-sm text-zinc-500 sm:flex-row sm:justify-between dark:border-zinc-800">
        <p>Hecho con Next.js, Gemini, Telegram, Vercel y Turso.</p>
        <nav className="flex gap-4">
          <a href={REPO} className="hover:underline">
            Código en GitHub
          </a>
          <Link href="/panel" className="hover:underline">
            Acceso dueño
          </Link>
        </nav>
      </footer>
    </main>
  );
}
