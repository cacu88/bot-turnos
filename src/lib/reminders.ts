import { and, eq, gte, isNull, lt, lte } from "drizzle-orm";
import { db } from "../db/index.ts";
import { appointments, messages } from "../db/schema.ts";
import type { Button, Send } from "./bot.ts";
import { business } from "./business.ts";
import { formatUy, uyTime, type Booking } from "./schedule.ts";
import type { Effects } from "./tools.ts";

// Recordatorios del día anterior: a cada cliente con turno mañana le llega un
// mensaje con dos botones (Confirmo / Cancelar). Lo dispara un cron una vez por día.

const HOUR = 3_600_000;
// Si reservó hace menos de esto, no hace falta recordarle (lo acaba de hacer).
// Corto a propósito: el cron corre una vez por día, el que quede afuera no tiene otra chance.
const RECENT_BOOKING_HOURS = 2;

const when = (ms: number) => `${formatUy(ms).long} a las ${formatUy(ms).time}`;

// Si el turno ya está confirmado (ej: el dueño lo marcó porque el cliente avisó por
// teléfono), no se le vuelve a preguntar: solo queda la opción de avisar que no va.
export function reminderButtons(id: number, confirmed = false): Button[] {
  if (confirmed) return [{ text: "❌ No puedo ir", action: `cancel:${id}` }];
  return [
    { text: "✅ Confirmo", action: `confirm:${id}` },
    { text: "❌ Cancelar", action: `cancel:${id}` },
  ];
}

export function reminderText(a: { customerName: string; service: string; startsAt: number; confirmedAt: number | null }): string {
  const greeting = `¡Hola ${a.customerName}! 👋`;
  const place = `en ${business.name} (${business.address})`;
  return a.confirmedAt !== null
    ? `${greeting} Te esperamos mañana, ${when(a.startsAt)}, ${place} para tu ${a.service} ✂️ Si al final no podés venir, avisame con el botón.`
    : `${greeting} Te recuerdo tu turno de ${a.service} mañana, ${when(a.startsAt)}, ${place}. ¿Nos confirmás si venís?`;
}

// La fecha de mañana en Uruguay ("2026-12-11").
function tomorrowUy(now: number): string {
  const noonToday = uyTime(formatUy(now).date, "12:00")!;
  return formatUy(noonToday + 24 * HOUR).date;
}

export async function sendReminders(
  send: Send,
  now = Date.now(),
  // canReach: a quién se le puede escribir primero gratis (en WhatsApp no: ver channels.ts).
  { includeRecent = false, canReach = () => true }: { includeRecent?: boolean; canReach?: (chatId: string) => boolean } = {},
): Promise<{ sent: number; failed: number }> {
  const recentLimit = includeRecent ? now : now - RECENT_BOOKING_HOURS * HOUR;
  const from = uyTime(tomorrowUy(now), "00:00")!;
  const due = await db
    .select()
    .from(appointments)
    .where(
      and(
        isNull(appointments.cancelledAt),
        isNull(appointments.reminderSentAt),
        gte(appointments.startsAt, from),
        lt(appointments.startsAt, from + 24 * HOUR),
        lte(appointments.createdAt, recentLimit),
      ),
    );

  let sent = 0;
  let failed = 0;
  for (const a of due) {
    if (!canReach(a.chatId)) continue;
    // Se marca ANTES de mandar: si el cron corre dos veces a la vez, solo uno lo manda.
    const claimed = await db
      .update(appointments)
      .set({ reminderSentAt: now })
      // También se chequea que siga activo: pudo cancelarse mientras se mandaban los anteriores.
      .where(and(eq(appointments.id, a.id), isNull(appointments.reminderSentAt), isNull(appointments.cancelledAt)))
      .returning({ id: appointments.id });
    if (claimed.length === 0) continue;

    const text = reminderText(a);
    try {
      await send(a.chatId, text, reminderButtons(a.id, a.confirmedAt !== null));
    } catch (error) {
      // No llegó (ej: el cliente bloqueó el bot): se desmarca para poder reintentar.
      console.error("No se pudo mandar el recordatorio", a.id, error);
      await db.update(appointments).set({ reminderSentAt: null }).where(eq(appointments.id, a.id));
      failed++;
      continue;
    }
    sent++;
    // Queda en la charla: si el cliente contesta escribiendo ("no llego"), la IA sabe de qué habla.
    // Si falla, se sigue: el recordatorio ya llegó y faltan los de los demás.
    await db
      .insert(messages)
      .values({ chatId: a.chatId, role: "bot", text, createdAt: now })
      .catch((error) => console.error("No se pudo guardar el recordatorio en la charla", a.id, error));
  }
  return { sent, failed };
}

// El cliente tocó un botón del recordatorio. Solo puede tocar los de SUS turnos.
export async function answerButton(
  chatId: string,
  action: string,
  now = Date.now(),
): Promise<{ label: string; reply: string; effects: Effects }> {
  const effects: Effects = {};
  const match = /^(confirm|cancel):(\d+)$/.exec(action);
  if (!match) return { label: action, reply: "No entendí ese botón 🤔 ¿Me escribís qué necesitás?", effects };
  const [, kind, id] = match;
  const label = kind === "confirm" ? "✅ Confirmo" : "❌ Cancelar"; // (el "No puedo ir" también es cancel)

  const [a] = await db
    .select()
    .from(appointments)
    .where(and(eq(appointments.id, Number(id)), eq(appointments.chatId, chatId)));
  if (!a || a.cancelledAt !== null || a.startsAt <= now) {
    return { label, reply: "Ese turno ya no está activo. Si querés, te busco otro horario 🙂", effects };
  }
  const booking: Booking = { id: a.id, service: a.service, startsAt: a.startsAt, customerName: a.customerName };

  // Cada UPDATE vuelve a exigir que el turno siga activo: si tocan Confirmo y
  // Cancelar casi a la vez, gana uno solo y el otro ve "ya no está activo".
  const inactive = { label, reply: "Ese turno ya no está activo. Si querés, te busco otro horario 🙂", effects };
  if (kind === "confirm") {
    // Solo se avisa al dueño la primera vez.
    const first = await db
      .update(appointments)
      .set({ confirmedAt: now })
      .where(and(eq(appointments.id, a.id), isNull(appointments.cancelledAt), isNull(appointments.confirmedAt)))
      .returning({ id: appointments.id });
    if (first.length) {
      effects.confirmed = booking;
    } else {
      const [current] = await db.select({ cancelledAt: appointments.cancelledAt }).from(appointments).where(eq(appointments.id, a.id));
      if (current?.cancelledAt !== null) return inactive;
    }
    return { label, reply: `¡Genial, te esperamos ${when(a.startsAt)}! ✂️`, effects };
  }

  const done = await db
    .update(appointments)
    .set({ cancelledAt: now })
    .where(and(eq(appointments.id, a.id), isNull(appointments.cancelledAt)))
    .returning({ id: appointments.id });
  if (done.length === 0) return inactive;
  effects.cancelled = booking;
  return {
    label,
    reply: `Listo, cancelé tu turno de ${a.service} del ${when(a.startsAt)}. Si querés otro día, escribime y te busco horario.`,
    effects,
  };
}
