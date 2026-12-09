import { and, asc, desc, eq, gt, gte, isNull, lt } from "drizzle-orm";
import { db } from "../db/index.ts";
import { appointments, blockedDays, messages } from "../db/schema.ts";
import type { Send } from "./bot.ts";
import { canStartChat, FREE_REPLY_WINDOW_MS } from "./channels.ts";
import { business } from "./business.ts";
import { formatUy, uyTime, type Booking } from "./schedule.ts";

// Lo que hace el dueño desde el panel: ver la agenda, cancelar turnos y bloquear días.
// Sin nada de páginas ni cookies: así se puede probar solo (y el panel solo llama acá).

const DAY = 24 * 3_600_000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type Channel = "Telegram" | "WhatsApp";
export type AgendaItem = Booking & { time: string; confirmed: boolean; price: number; channel: Channel };

// Por dónde reservó el cliente (sale del prefijo del chat: "whatsapp:...", "telegram:...").
export const channelOf = (chatId: string): Channel => (chatId.startsWith("whatsapp:") ? "WhatsApp" : "Telegram");

const priceOf = (service: string) => business.services.find((s) => s.name === service)?.price ?? 0;

// "2026-12-10" + 1 → "2026-12-11" (en hora de Uruguay). null si la fecha no existe.
export function addDays(date: string, days: number): string | null {
  const noon = DATE_RE.test(date) ? uyTime(date, "12:00") : null;
  return noon === null ? null : formatUy(noon + days * DAY).date;
}

export function isValidDate(date: string): boolean {
  return addDays(date, 0) === date;
}

// Turnos activos de un día, en orden.
export async function dayAgenda(date: string): Promise<AgendaItem[]> {
  const from = isValidDate(date) ? uyTime(date, "00:00")! : null;
  if (from === null) return [];
  const rows = await db
    .select()
    .from(appointments)
    .where(and(isNull(appointments.cancelledAt), gte(appointments.startsAt, from), lt(appointments.startsAt, from + DAY)))
    .orderBy(asc(appointments.startsAt));
  return rows.map((a) => ({
    id: a.id,
    service: a.service,
    startsAt: a.startsAt,
    customerName: a.customerName,
    time: formatUy(a.startsAt).time,
    confirmed: a.confirmedAt !== null,
    price: priceOf(a.service),
    channel: channelOf(a.chatId),
  }));
}

const shortWeekday = new Intl.DateTimeFormat("es-UY", { timeZone: "America/Montevideo", weekday: "short" });

// Números del día para el dueño: cuántos turnos, cuántos confirmaron y cuánto factura si vienen todos.
export function dayStats(items: AgendaItem[]) {
  return {
    total: items.length,
    confirmed: items.filter((a) => a.confirmed).length,
    revenue: items.reduce((sum, a) => sum + a.price, 0),
  };
}

// El dueño marca un turno como confirmado (ej: el cliente le avisó por teléfono).
// Solo turnos activos que todavía no empezaron; confirmar dos veces no cambia nada.
export async function confirmByOwner(id: number, now = Date.now()): Promise<boolean> {
  const done = await db
    .update(appointments)
    .set({ confirmedAt: now })
    .where(and(eq(appointments.id, id), isNull(appointments.cancelledAt), isNull(appointments.confirmedAt), gt(appointments.startsAt, now)))
    .returning({ id: appointments.id });
  return done.length > 0;
}

// Resumen de los próximos días: cuántos turnos hay y si está bloqueado (2 consultas en total).
export async function weekSummary(fromDate: string, days = 7) {
  const dates = Array.from({ length: days }, (_, i) => addDays(fromDate, i)).filter((d): d is string => d !== null);
  if (dates.length === 0) return [];
  const from = uyTime(dates[0], "00:00")!;
  const [rows, blocked] = await Promise.all([
    db
      .select({ startsAt: appointments.startsAt })
      .from(appointments)
      .where(and(isNull(appointments.cancelledAt), gte(appointments.startsAt, from), lt(appointments.startsAt, from + days * DAY))),
    db.select({ date: blockedDays.date }).from(blockedDays).where(and(gte(blockedDays.date, dates[0]), lt(blockedDays.date, addDays(dates[0], days)!))),
  ]);
  const blockedSet = new Set(blocked.map((b) => b.date));
  return dates.map((date) => dayCard(date, rows.filter((r) => formatUy(r.startsAt).date === date).length, blockedSet.has(date)));
}

export type DayCard = ReturnType<typeof dayCard>;

// Una tarjeta de la semana (la usan el panel real y el demo).
export function dayCard(date: string, count: number, blocked: boolean) {
  const noon = uyTime(date, "12:00")!;
  return {
    date,
    label: formatUy(noon).long,
    weekday: shortWeekday.format(noon).replace(".", ""), // "mié"
    dayNumber: Number(date.slice(8)),
    count,
    blocked,
    closed: isClosedWeekday(date), // día que no abre (ej: domingo)
  };
}

export function isClosedWeekday(date: string): boolean {
  return !business.openDays.includes(new Date(uyTime(date, "12:00")!).getUTCDay());
}

export async function blockedDay(date: string) {
  const [row] = await db.select().from(blockedDays).where(eq(blockedDays.date, date));
  return row ?? null;
}

// El dueño cancela un turno: se libera el horario y se le avisa al cliente.
// Si el aviso falla (ej: el cliente bloqueó el bot), el turno igual queda cancelado.
// Solo turnos que todavía no empezaron (el servidor lo controla, no solo la pantalla).
export async function cancelByOwner(id: number, send: Send, now = Date.now()): Promise<{ ok: boolean; notified: boolean }> {
  const [a] = await db
    .update(appointments)
    .set({ cancelledAt: now })
    .where(and(eq(appointments.id, id), isNull(appointments.cancelledAt), gt(appointments.startsAt, now)))
    .returning();
  if (!a) return { ok: false, notified: false };
  const { long, time } = formatUy(a.startsAt);
  if (!(await canReachNow(a.chatId, now))) return { ok: true, notified: false };
  const text = `Hola ${a.customerName}, te aviso que tuvimos que cancelar tu turno de ${a.service} del ${long} a las ${time} 🙏 Perdón por las molestias. Si querés, escribime y te busco otro horario.`;
  try {
    await send(a.chatId, text);
  } catch (error) {
    console.error("No se pudo avisar la cancelación al cliente", a.id, error);
    return { ok: true, notified: false };
  }
  // Queda en la charla, así la IA entiende si el cliente responde.
  await db
    .insert(messages)
    .values({ chatId: a.chatId, role: "bot", text, createdAt: now })
    .catch((error) => console.error("No se pudo guardar el aviso en la charla", a.id, error));
  return { ok: true, notified: true };
}

// En WhatsApp solo se le puede escribir gratis a quien escribió en las últimas 24 horas.
// Se mira antes de mandar: Meta acepta el envío igual y recién después avisa que no lo entregó.
async function canReachNow(chatId: string, now: number): Promise<boolean> {
  if (canStartChat(chatId)) return true;
  const [last] = await db
    .select({ at: messages.createdAt })
    .from(messages)
    .where(and(eq(messages.chatId, chatId), eq(messages.role, "user")))
    .orderBy(desc(messages.createdAt))
    .limit(1);
  return Boolean(last) && now - last.at < FREE_REPLY_WINDOW_MS;
}

// Devuelve cuántos turnos ya había ese día (el bloqueo no los cancela: lo decide el dueño).
export async function blockDay(date: string, reason: string, now = Date.now()): Promise<{ ok: boolean; error?: string; existing?: number }> {
  if (!isValidDate(date)) return { ok: false, error: "Fecha inválida" };
  if (uyTime(date, "23:59")! < now) return { ok: false, error: "Esa fecha ya pasó" };
  await db
    .insert(blockedDays)
    .values({ date, reason: reason.trim().slice(0, 80) || null, createdAt: now })
    .onConflictDoUpdate({ target: blockedDays.date, set: { reason: reason.trim().slice(0, 80) || null } });
  return { ok: true, existing: (await dayAgenda(date)).length };
}

export async function unblockDay(date: string): Promise<void> {
  await db.delete(blockedDays).where(eq(blockedDays.date, date));
}

// Días bloqueados de hoy en adelante.
export async function upcomingBlockedDays(today: string) {
  return db.select().from(blockedDays).where(gte(blockedDays.date, today)).orderBy(asc(blockedDays.date));
}
