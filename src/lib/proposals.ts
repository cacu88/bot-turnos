import { and, eq, isNull } from "drizzle-orm";
import { canStartChat } from "./channels.ts";
import { db } from "../db/index.ts";
import { pendingBookings } from "../db/schema.ts";
import type { Button } from "./bot.ts";
import { book, checkBooking, formatUy, freeSlots, type BookingInput, type Result } from "./schedule.ts";
import type { Effects } from "./tools.ts";

// Confirmación obligatoria: la IA no reserva, arma una PROPUESTA. El cliente ve un
// resumen escrito por el código (no por la IA) y el turno se guarda recién cuando
// toca "✅ Reservar". Así nunca se reserva algo que el cliente no aprobó.

const HOUR = 3_600_000;
const EXPIRES_HOURS = 2; // una propuesta vieja ya no vale: los horarios pudieron cambiar

export type Proposal = { id: number; text: string; buttons: Button[] };

function proposalText(input: { service: string; startsAt: number; name: string }): string {
  const { long, time } = formatUy(input.startsAt);
  return `Te reservo esto:\n✂️ ${input.service}\n📅 ${long} a las ${time}\n👤 ${input.name}\n\n¿Lo confirmo?`;
}

export async function propose(chatId: string, input: BookingInput, now = Date.now()): Promise<Result & { proposal?: Proposal }> {
  const checked = await checkBooking(chatId, input, now);
  if (!checked.ok) return checked;
  // La propuesta anterior de este chat deja de valer (sus botones ya no reservan).
  await db
    .update(pendingBookings)
    .set({ closedAt: now })
    .where(and(eq(pendingBookings.chatId, chatId), isNull(pendingBookings.closedAt)));
  const [row] = await db
    .insert(pendingBookings)
    .values({ chatId, date: input.date, time: input.time, service: checked.service.name, customerName: checked.name, createdAt: now })
    .returning({ id: pendingBookings.id });
  const proposal: Proposal = {
    id: row.id,
    text: proposalText({ service: checked.service.name, startsAt: checked.startsAt, name: checked.name }),
    buttons: [
      { text: "✅ Reservar", action: `book:${row.id}` },
      { text: "✏️ Cambiar", action: `change:${row.id}` },
    ],
  };
  return { ok: true, proposal };
}

// El cliente tocó "✅ Reservar" o "✏️ Cambiar". Solo valen los botones de SU chat.
export async function answerProposal(
  chatId: string,
  action: string,
  now = Date.now(),
): Promise<{ label: string; reply: string; effects: Effects }> {
  const effects: Effects = {};
  const [, kind, id] = /^(book|change):(\d+)$/.exec(action) ?? [];
  if (!kind) return { label: action, reply: "No entendí ese botón 🤔 ¿Me escribís qué necesitás?", effects };
  const label = kind === "book" ? "✅ Reservar" : "✏️ Cambiar";

  const [p] = await db
    .select()
    .from(pendingBookings)
    .where(and(eq(pendingBookings.id, Number(id)), eq(pendingBookings.chatId, chatId)));
  const stale = { label, reply: "Esa propuesta ya no vale. Decime qué día y horario querés y te la armo de nuevo 🙂", effects };
  if (!p || p.closedAt !== null) return stale;

  // Se cierra ANTES de reservar: si toca dos veces rápido, solo una reserva.
  const claimed = await db
    .update(pendingBookings)
    .set({ closedAt: now })
    .where(and(eq(pendingBookings.id, p.id), isNull(pendingBookings.closedAt)))
    .returning({ id: pendingBookings.id });
  if (claimed.length === 0) return stale;

  if (kind === "change") return { label, reply: "Dale, ¿qué querés cambiar? (día, hora, servicio o nombre)", effects };
  if (now - p.createdAt > EXPIRES_HOURS * HOUR) return stale;

  // Se vuelve a validar todo: el horario pudo ocuparse mientras el cliente lo pensaba.
  const { booking, ...result } = await book(chatId, { date: p.date, time: p.time, service: p.service, name: p.customerName }, now);
  if (!booking) {
    const error = result.ok ? "" : result.error;
    const reply = error.startsWith("Ya tiene un turno")
      ? `No pude reservarlo: ${error.replace("Ya tiene", "ya tenés").replace("tiene que", "tenés que")}`
      : await alternatives(p.date, p.time, p.service, now);
    return { label, reply, effects };
  }
  effects.booked = booking;
  const { long, time } = formatUy(booking.startsAt);
  // Donde el bot no puede escribir primero (WhatsApp) no va a haber recordatorio: se avisa ahora.
  const followUp = canStartChat(chatId) ? "" : "\n\nSi al final no podés venir, escribime y lo cancelo.";
  return { label, reply: `¡Listo! Tu turno quedó reservado: ${booking.service} el ${long} a las ${time} ✂️${followUp}`, effects };
}

// El horario se ocupó mientras el cliente lo pensaba: le ofrecemos los más cercanos ese día.
async function alternatives(date: string, time: string, service: string, now: number): Promise<string> {
  const slots = await freeSlots(date, service, now);
  const free = slots.ok ? (slots.free as string[]) : [];
  if (free.length === 0) return `Uy, las ${time} se ocupó y ese día ya no quedan horarios 😕 ¿Te busco otro día?`;
  const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const closest = [...free].sort((a, b) => Math.abs(minutes(a) - minutes(time)) - Math.abs(minutes(b) - minutes(time))).slice(0, 3).sort();
  return `Uy, las ${time} se ocupó recién 😕 Ese día quedan libres: ${closest.join(", ")}. ¿Te sirve alguno?`;
}
