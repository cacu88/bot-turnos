import { business } from "@/lib/business";

// Página de presentación (para el portfolio). El bot vive en Telegram.
export default function Home() {
  const username = process.env.TELEGRAM_BOT_USERNAME;
  return (
    <main className="mx-auto flex min-h-full max-w-xl flex-col justify-center gap-6 p-8">
      <h1 className="text-3xl font-semibold">✂️ {business.name}</h1>
      <p className="text-lg text-zinc-600 dark:text-zinc-300">
        Asistente con IA que responde consultas y reserva turnos por Telegram, las 24 horas.
      </p>
      <ul className="list-disc space-y-1 pl-5 text-zinc-600 dark:text-zinc-300">
        <li>Consulta horarios libres reales y reserva sin superposiciones.</li>
        <li>Avisa al dueño de cada turno nuevo o cancelado.</li>
        <li>Entiende lenguaje natural: &quot;mañana de tardecita&quot;, &quot;para mi hijo&quot;.</li>
      </ul>
      {username && (
        <a
          href={`https://t.me/${username}`}
          className="w-fit rounded-xl bg-sky-600 px-5 py-3 font-semibold text-white hover:bg-sky-500"
        >
          Probalo en Telegram →
        </a>
      )}
      <p className="text-sm text-zinc-500">Negocio de demostración: los turnos no son reales.</p>
    </main>
  );
}
