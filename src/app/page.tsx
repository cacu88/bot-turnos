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

// Hechos del producto (no métricas inventadas).
const FACTS = [
  ["⚡", "Responde al instante, 24/7"],
  ["✅", "Reserva solo con un toque del cliente"],
  ["⏰", "Recordatorio automático el día anterior"],
  ["💬", "Telegram hoy, WhatsApp también"],
] as const;

// Datos fijos de la vista previa del panel (el panel de ejemplo completo está en /panel/demo).
const PREVIEW = [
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

const STEPS = [
  {
    title: "El cliente escribe cuando quiere",
    text: "Pregunta como le sale: “mañana de tardecita”, “para mi hijo”, “¿cuánto sale la barba?”. El bot entiende y contesta precios, horarios y dirección.",
    tags: ["Lenguaje natural", "24/7"],
  },
  {
    title: "Elige un horario libre y confirma",
    text: "Solo ofrece horarios libres reales y nunca reserva dos turnos a la misma hora. El turno se guarda recién cuando el cliente toca ✅.",
    tags: ["Sin superposiciones", "Sin reservas por error"],
  },
  {
    title: "Vos lo ves y el bot hace el seguimiento",
    text: "Te avisa de cada turno nuevo, el día anterior le pide al cliente que confirme y todo queda en tu panel.",
    tags: ["Aviso al dueño", "Menos faltazos"],
  },
] as const;

const USES = [
  "Barberías",
  "Peluquerías",
  "Consultorios",
  "Estética y uñas",
  "Clases particulares",
  "Estudios y talleres",
];

const STACK = [
  [
    "IA con herramientas",
    "Gemini consulta la agenda real; nunca inventa horarios.",
  ],
  [
    "Next.js + Vercel",
    "Webhook que responde al instante, recordatorios con cron.",
  ],
  [
    "Base Turso (SQLite)",
    "Cada mensaje se procesa una sola vez; sin turnos duplicados.",
  ],
  ["Seguro", "Límite de mensajes por cliente y panel con contraseña."],
] as const;

const card = "rounded-2xl border border-zinc-200 dark:border-zinc-800";

export default function Home() {
  const username = process.env.TELEGRAM_BOT_USERNAME;
  const telegram = username ? `https://t.me/${username}` : undefined;
  return (
    <>
      <header className="sticky top-0 z-10 border-b border-zinc-200/70 bg-white/80 backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-950/80">
        <nav className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-6">
          <Link href="/" className="font-semibold">
            ✂️ Turnos con IA
          </Link>
          <div className="flex items-center gap-5 text-sm">
            <Link
              href="/panel/demo"
              className="hidden text-zinc-600 hover:text-zinc-900 sm:block dark:text-zinc-400 dark:hover:text-white"
            >
              Panel de ejemplo
            </Link>
            <a
              href={REPO}
              className="hidden text-zinc-600 hover:text-zinc-900 sm:block dark:text-zinc-400 dark:hover:text-white"
            >
              GitHub
            </a>
            <Link
              href="/panel"
              className="text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
            >
              Acceso dueño
            </Link>
            {telegram && (
              <a
                href={telegram}
                className="rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white hover:bg-sky-500"
              >
                Probar el bot
              </a>
            )}
          </div>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-col gap-16 px-6 pt-8 pb-10 sm:gap-24 lg:pt-14">
        {/* Hero */}
        <section className="flex flex-col gap-10">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="flex flex-col gap-6 lg:col-span-6">
              <p className="w-fit rounded-full bg-sky-50 px-3 py-1 text-sm font-medium text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                Asistente de turnos con IA
              </p>
              <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">
                Tus clientes reservan solos, las 24 horas.
              </h1>
              <p className="text-lg text-zinc-600 sm:text-xl dark:text-zinc-300">
                Un bot que contesta consultas, ofrece horarios libres y agenda
                turnos por chat. Vos solo mirás la agenda.
              </p>
              <div className="flex flex-wrap gap-3">
                {telegram && (
                  <a
                    href={telegram}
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
            </div>

            <div className="flex flex-col items-center gap-3 lg:col-span-6">
              <figure
                aria-label="Conversación de ejemplo con el bot"
                className="w-full max-w-md rounded-3xl border border-zinc-200 bg-zinc-50 p-4 shadow-lg shadow-zinc-200/60 dark:border-zinc-800 dark:bg-zinc-950 dark:shadow-none"
              >
                <figcaption className="mb-3 flex items-center gap-3 border-b border-zinc-200 pb-3 dark:border-zinc-800">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-600 text-white">
                    ✂️
                  </span>
                  <span className="flex flex-col">
                    <span className="text-sm font-semibold">
                      {business.name}
                    </span>
                    <span className="text-xs text-zinc-500">
                      bot · responde al instante
                    </span>
                  </span>
                </figcaption>
                <ol className="flex flex-col gap-1.5 text-sm leading-snug">
                  {CHAT.map((m, i) =>
                    m.from === "event" ? (
                      <li
                        key={i}
                        className="my-0.5 self-center rounded-full bg-zinc-200 px-3 py-0.5 text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                      >
                        {m.text}
                      </li>
                    ) : (
                      <li
                        key={i}
                        className={`flex flex-col gap-1 ${m.from === "client" ? "items-end" : "items-start"}`}
                      >
                        <p
                          className={`max-w-[85%] rounded-2xl px-3 py-1.5 whitespace-pre-line ${m.from === "client" ? "rounded-br-sm bg-sky-600 text-white" : "rounded-bl-sm bg-white shadow-sm dark:bg-zinc-800"}`}
                        >
                          {m.text}
                        </p>
                        {m.buttons && (
                          <div className="flex w-[85%] gap-1">
                            {m.buttons.map((b) => (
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
                    ),
                  )}
                </ol>
              </figure>
              <p className="text-center text-xs text-zinc-500">
                Demo con un negocio ficticio ({business.name}): los turnos no
                son reales.
              </p>
            </div>
          </div>

          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {FACTS.map(([icon, text]) => (
              <li
                key={text}
                className={`${card} flex items-center gap-3 px-4 py-3 text-sm font-medium`}
              >
                <span className="text-xl" aria-hidden>
                  {icon}
                </span>
                {text}
              </li>
            ))}
          </ul>
        </section>

        {/* Panel */}
        <section className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="flex flex-col gap-4 lg:col-span-5">
            <p className="text-sm font-semibold tracking-wide text-sky-700 uppercase dark:text-sky-400">
              Para el dueño
            </p>
            <h2 className="text-3xl font-semibold tracking-tight">
              Tu agenda, siempre al día
            </h2>
            <p className="text-zinc-600 dark:text-zinc-400">
              Desde el celular o la compu, sin instalar nada.
            </p>
            <ul className="flex flex-col gap-2 text-zinc-700 dark:text-zinc-300">
              {[
                "Turnos de hoy y de los próximos 7 días",
                "Quién confirmó y cuánto vas a facturar",
                "Confirmar o cancelar (el bot le avisa al cliente)",
                "Bloquear feriados y vacaciones",
              ].map((t) => (
                <li key={t} className="flex gap-2">
                  <span className="text-sky-600" aria-hidden>
                    ✓
                  </span>
                  {t}
                </li>
              ))}
            </ul>
            <Link
              href="/panel/demo"
              className="mt-2 w-fit font-semibold text-sky-700 hover:underline dark:text-sky-400"
            >
              Abrir el panel de ejemplo →
            </Link>
          </div>

          <Link
            href="/panel/demo"
            aria-label="Vista previa del panel del dueño"
            className={`${card} group overflow-hidden bg-white shadow-lg shadow-zinc-200/60 transition hover:-translate-y-0.5 lg:col-span-7 dark:bg-zinc-950 dark:shadow-none`}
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
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  ["4", "Turnos", false],
                  ["3/4", "Confirmados", false],
                  ["$U 1.850", "Facturación", true],
                ].map(([v, l, main]) => (
                  <div
                    key={String(l)}
                    className={`rounded-xl px-2 py-2.5 ${main ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" : "bg-zinc-100 dark:bg-zinc-900"}`}
                  >
                    <p className="text-lg font-semibold tabular-nums">{v}</p>
                    <p
                      className={`text-xs ${main ? "opacity-70" : "text-zinc-500"}`}
                    >
                      {l}
                    </p>
                  </div>
                ))}
              </div>
              <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 text-sm dark:divide-zinc-800 dark:border-zinc-800">
                {PREVIEW.map(([time, name, service, price, ok]) => (
                  <li
                    key={time}
                    className="flex items-center gap-3 px-3 py-2.5"
                  >
                    <span className="font-semibold tabular-nums">{time}</span>
                    <span className="min-w-0 flex-1 truncate">
                      {name}{" "}
                      <span className="text-zinc-500">
                        · {service} · $U {price}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${ok ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300" : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"}`}
                    >
                      {ok ? "Confirmado" : "Sin confirmar"}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="grid grid-cols-7 gap-1.5 text-center">
                {WEEK.map(([d, n], i) => (
                  <div
                    key={d}
                    className={`rounded-lg border py-1.5 ${i === 0 ? "border-zinc-900 dark:border-white" : "border-zinc-200 dark:border-zinc-800"} ${n === "—" ? "opacity-40" : ""}`}
                  >
                    <p className="text-[10px] text-zinc-500">{d}</p>
                    <p className="text-sm font-semibold">{n}</p>
                  </div>
                ))}
              </div>
            </div>
          </Link>
        </section>

        {/* Cómo funciona */}
        <section className="flex flex-col gap-6 lg:gap-8">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold tracking-wide text-sky-700 uppercase dark:text-sky-400">
              Cómo funciona
            </p>
            <h2 className="text-3xl font-semibold tracking-tight">
              De la consulta al turno, sin que intervengas
            </h2>
          </div>
          <ol className="grid gap-6 lg:grid-cols-3 lg:gap-4">
            {STEPS.map((s, i) => (
              <li
                key={s.title}
                className="flex flex-col gap-2 border-l-2 border-zinc-200 pl-4 lg:gap-3 lg:rounded-2xl lg:border lg:p-5 dark:border-zinc-800"
              >
                <span className="hidden h-8 w-8 items-center justify-center rounded-full bg-zinc-900 lg:flex text-sm font-semibold text-white dark:bg-white dark:text-zinc-900">
                  {i + 1}
                </span>
                <h3 className="font-semibold">
                  <span className="lg:hidden">{i + 1}. </span>
                  {s.title}
                </h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  {s.text}
                </p>
                <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
                  {s.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Rubros + cómo está hecho */}
        <section className="grid gap-4 lg:grid-cols-2">
          <div className={`${card} flex flex-col gap-3 p-5 sm:gap-4 sm:p-6`}>
            <h2 className="text-xl font-semibold">
              Sirve para cualquier negocio con agenda
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Servicios, precios, horarios y dirección se cambian en un solo
              lugar. La demo es una barbería.
            </p>
            <ul className="flex flex-wrap gap-2">
              {USES.map((u) => (
                <li
                  key={u}
                  className="rounded-full border border-zinc-300 px-3 py-1 text-sm dark:border-zinc-700"
                >
                  {u}
                </li>
              ))}
            </ul>
          </div>
          <div className={`${card} flex flex-col gap-3 p-5 sm:gap-4 sm:p-6`}>
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-xl font-semibold">Cómo está hecho</h2>
              <a
                href={REPO}
                className="text-sm font-medium text-sky-700 hover:underline dark:text-sky-400"
              >
                Ver el código →
              </a>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2">
              {STACK.map(([t, d]) => (
                <div key={t}>
                  <dt className="text-sm font-semibold">{t}</dt>
                  <dd className="text-sm text-zinc-600 dark:text-zinc-400">
                    {d}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="flex flex-col items-start gap-4 rounded-3xl bg-zinc-900 p-8 text-white sm:flex-row sm:items-center sm:justify-between sm:p-10 dark:bg-zinc-100 dark:text-zinc-900">
          <div className="flex flex-col gap-1">
            <h2 className="text-2xl font-semibold">
              ¿Querés uno para tu negocio?
            </h2>
            <p className="opacity-70">
              Probá cómo lo vivirían tus clientes: escribile al bot como si
              fueras uno.
            </p>
          </div>
          {telegram ? (
            <a
              href={telegram}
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

        <footer className="border-t border-zinc-200 pt-6 text-sm text-zinc-500 dark:border-zinc-800">
          <p>
            Demo de portfolio · Hecho con Next.js, Gemini, Telegram, Vercel y
            Turso.
          </p>
        </footer>
      </main>
    </>
  );
}
