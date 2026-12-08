import { and, asc, eq, gt, isNull } from "drizzle-orm";
import { db } from "../db/index.ts";
import { appointments, blockedDays } from "../db/schema.ts";
import { business } from "./business.ts";

// La agenda: horarios libres, reservar y cancelar. Todo se valida acá
// (no se confía en la IA): si inventa una fecha o un horario, se rechaza.

const MINUTE = 60_000;
// Uruguay está en UTC-3 todo el año (sin horario de verano desde 2015).
const UY_OFFSET = "-03:00";

export type Result = { ok: true; [k: string]: unknown } | { ok: false; error: string };
export type Booking = { id: number; service: string; startsAt: number; customerName: string };

// "2026-12-12" + "10:30" → ms UTC. null si la fecha no existe (ej: 30 de febrero).
export function uyTime(date: string, time: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const ms = Date.parse(`${date}T${time}:00${UY_OFFSET}`);
  if (Number.isNaN(ms)) return null;
  // Date.parse acepta "2026-02-30" y lo pasa a marzo: se rechaza si no vuelve igual.
  return formatUy(ms).date === date && formatUy(ms).time === time ? ms : null;
}

const dateFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Montevideo", year: "numeric", month: "2-digit", day: "2-digit" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Montevideo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dayFmt = new Intl.DateTimeFormat("es-UY", { timeZone: "America/Montevideo", weekday: "long", day: "numeric", month: "long" });

export function formatUy(ms: number) {
  return { date: dateFmt.format(ms), time: timeFmt.format(ms), long: dayFmt.format(ms) };
}

function serviceNamed(name: string) {
  return business.services.find((s) => s.name.toLowerCase() === name.trim().toLowerCase());
}

async function activeBetween(from: number, to: number) {
  return db
    .select({ startsAt: appointments.startsAt, endsAt: appointments.endsAt })
    .from(appointments)
    .where(and(isNull(appointments.cancelledAt), gt(appointments.endsAt, from)))
    .then((rows) => rows.filter((r) => r.startsAt < to));
}

// Horarios en que puede empezar ese servicio ese día.
export async function freeSlots(date: string, serviceName: string, now = Date.now()): Promise<Result> {
  const service = serviceNamed(serviceName);
  if (!service) return { ok: false, error: `No existe el servicio "${serviceName}". Opciones: ${business.services.map((s) => s.name).join(", ")}` };
  const opens = uyTime(date, business.opens);
  const closes = uyTime(date, business.closes);
  if (opens === null || closes === null) return { ok: false, error: `Fecha inválida: "${date}" (usar YYYY-MM-DD)` };
  if (closes <= now) return { ok: false, error: "Esa fecha ya pasó" };
  // El día de la semana se toma al mediodía de Uruguay (evita líos de huso horario).
  const weekday = new Date(uyTime(date, "12:00")!).getUTCDay();
  if (!business.openDays.includes(weekday)) return { ok: true, date, closed: true, free: [] };
  // Día bloqueado por el dueño (feriado, vacaciones).
  const [blocked] = await db.select().from(blockedDays).where(eq(blockedDays.date, date));
  if (blocked) return { ok: true, date, closed: true, motivo: blocked.reason ?? "el local no abre ese día", free: [] };

  const taken = await activeBetween(opens, closes);
  const length = service.minutes * MINUTE;
  const free: string[] = [];
  for (let start = opens; start + length <= closes; start += business.slotMinutes * MINUTE) {
    if (start < now + business.minNoticeMinutes * MINUTE) continue;
    const overlaps = taken.some((t) => start < t.endsAt && t.startsAt < start + length);
    if (!overlaps) free.push(formatUy(start).time);
  }
  return { ok: true, date, closed: false, service: service.name, free };
}

export async function upcomingFor(chatId: string, now = Date.now()): Promise<Booking[]> {
  return db
    .select({ id: appointments.id, service: appointments.service, startsAt: appointments.startsAt, customerName: appointments.customerName })
    .from(appointments)
    .where(and(eq(appointments.chatId, chatId), isNull(appointments.cancelledAt), gt(appointments.startsAt, now)))
    .orderBy(asc(appointments.startsAt));
}

export type BookingInput = { date: string; time: string; service: string; name: string };
type Checked = { ok: true; name: string; service: { name: string; minutes: number }; startsAt: number } | { ok: false; error: string };

// ¿Se puede reservar esto? Valida todo sin guardar nada (lo usa también la propuesta con botones).
export async function checkBooking(chatId: string, input: BookingInput, now = Date.now()): Promise<Checked> {
  const name = input.name.trim().slice(0, 40);
  if (!name) return { ok: false, error: "Falta el nombre del cliente" };
  const existing = await upcomingFor(chatId, now);
  if (existing.length > 0) {
    const e = existing[0];
    return { ok: false, error: `Ya tiene un turno reservado: ${e.service} el ${formatUy(e.startsAt).long} a las ${formatUy(e.startsAt).time}. Para otro, primero tiene que cancelar ese.` };
  }
  const slots = await freeSlots(input.date, input.service, now);
  if (!slots.ok) return slots;
  if (!(slots.free as string[]).includes(input.time)) {
    return { ok: false, error: `Las ${input.time} no está libre ese día. Libres: ${(slots.free as string[]).join(", ") || "ninguno"}` };
  }
  return { ok: true, name, service: serviceNamed(input.service)!, startsAt: uyTime(input.date, input.time)! };
}

export async function book(chatId: string, input: BookingInput, now = Date.now()): Promise<Result & { booking?: Booking }> {
  const checked = await checkBooking(chatId, input, now);
  if (!checked.ok) return checked;
  const { name, service, startsAt } = checked;
  try {
    const [row] = await db
      .insert(appointments)
      .values({ chatId, customerName: name, service: service.name, startsAt, endsAt: startsAt + service.minutes * MINUTE, createdAt: now })
      .returning();
    const booking = { id: row.id, service: row.service, startsAt, customerName: name };
    return { ok: true, confirmed: `${service.name} el ${formatUy(startsAt).long} a las ${input.time}, a nombre de ${name}`, booking };
  } catch (error) {
    // Alguien reservó esa misma hora justo antes (lo frena la base).
    // Drizzle envuelve el error de la base: el motivo real está en `cause`.
    const cause = (error as { cause?: unknown }).cause;
    if (`${error} ${cause}`.includes("UNIQUE")) return { ok: false, error: "Ese horario se acaba de ocupar. Ofrecé otro." };
    throw error;
  }
}

export async function cancel(chatId: string, now = Date.now()): Promise<Result & { booking?: Booking }> {
  const [next] = await upcomingFor(chatId, now);
  if (!next) return { ok: false, error: "No tiene turnos reservados" };
  await db.update(appointments).set({ cancelledAt: now }).where(eq(appointments.id, next.id));
  return { ok: true, cancelled: `${next.service} del ${formatUy(next.startsAt).long} a las ${formatUy(next.startsAt).time}`, booking: next };
}
