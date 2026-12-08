import { and, asc, eq, gte, isNull, lt } from "drizzle-orm";
import { db } from "../db/index.ts";
import { appointments, blockedDays, messages } from "../db/schema.ts";
import type { Send } from "./bot.ts";
import { formatUy, uyTime, type Booking } from "./schedule.ts";

// Lo que hace el dueño desde el panel: ver la agenda, cancelar turnos y bloquear días.
// Sin nada de páginas ni cookies: así se puede probar solo (y el panel solo llama acá).

const DAY = 24 * 3_600_000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type AgendaItem = Booking & { time: string; confirmed: boolean };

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
  }));
}

// Resumen de los próximos días: cuántos turnos hay y si está bloqueado.
export async function weekSummary(fromDate: string, days = 7) {
  const blocked = new Set((await db.select({ date: blockedDays.date }).from(blockedDays)).map((b) => b.date));
  const out: { date: string; label: string; count: number; blocked: boolean }[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(fromDate, i);
    if (!date) break;
    out.push({ date, label: formatUy(uyTime(date, "12:00")!).long, count: (await dayAgenda(date)).length, blocked: blocked.has(date) });
  }
  return out;
}

// El dueño cancela un turno: se libera el horario y se le avisa al cliente.
// Si el aviso falla (ej: el cliente bloqueó el bot), el turno igual queda cancelado.
export async function cancelByOwner(id: number, send: Send, now = Date.now()): Promise<{ ok: boolean; notified: boolean }> {
  const [a] = await db
    .update(appointments)
    .set({ cancelledAt: now })
    .where(and(eq(appointments.id, id), isNull(appointments.cancelledAt)))
    .returning();
  if (!a) return { ok: false, notified: false };
  if (a.startsAt <= now) return { ok: true, notified: false }; // ya pasó: no tiene sentido avisar
  const { long, time } = formatUy(a.startsAt);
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

export async function blockDay(date: string, reason: string, now = Date.now()): Promise<{ ok: boolean; error?: string }> {
  if (!isValidDate(date)) return { ok: false, error: "Fecha inválida" };
  if (uyTime(date, "23:59")! < now) return { ok: false, error: "Esa fecha ya pasó" };
  await db
    .insert(blockedDays)
    .values({ date, reason: reason.trim().slice(0, 80) || null, createdAt: now })
    .onConflictDoUpdate({ target: blockedDays.date, set: { reason: reason.trim().slice(0, 80) || null } });
  return { ok: true };
}

export async function unblockDay(date: string): Promise<void> {
  await db.delete(blockedDays).where(eq(blockedDays.date, date));
}

// Días bloqueados de hoy en adelante.
export async function upcomingBlockedDays(today: string) {
  return db.select().from(blockedDays).where(gte(blockedDays.date, today)).orderBy(asc(blockedDays.date));
}
