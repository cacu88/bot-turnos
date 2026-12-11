import { and, desc, eq, gt, sql } from "drizzle-orm";
import { db } from "../db/index.ts";
import { messages, processedUpdates } from "../db/schema.ts";
import { AiUnavailable, type Ai, type Turn } from "./ai.ts";
import { alertOwner } from "./alerts.ts";
import { business, systemPrompt } from "./business.ts";
import { createGemini } from "./gemini.ts";
import { answerProposal } from "./proposals.ts";
import { answerButton } from "./reminders.ts";
import { formatUy, upcomingFor, type Booking } from "./schedule.ts";
import { bookingTools, type Effects } from "./tools.ts";

// El corazón del bot, sin saber de qué canal viene el mensaje ni qué IA responde.

export type Incoming = {
  id: string; // único por canal, ej: "telegram:123" (para no contestar dos veces)
  chatId: string;
  text: string | null; // null = no es texto (foto, audio, sticker...)
  name: string | null;
  action?: string; // tocó un botón (ej: "confirm:12")
};

// Botón debajo de un mensaje. `action` vuelve en Incoming.action al tocarlo.
export type Button = { text: string; action: string };
export type Send = (chatId: string, text: string, buttons?: Button[]) => Promise<void>;

const MEMORY = 10; // cuántos mensajes de la conversación ve la IA
export const BUSY_REPLY = "Uy, estoy con mucha demanda en este momento 🙏 ¿Me escribís de nuevo en un minuto?";

// Límites de mensajes a la IA: protegen el cupo gratis de alguien que escribe sin
// parar (una persona o un programa). Pasado el límite no se llama a la IA.
// allChatsPerDay: entre todos los clientes (por si alguien usa muchas cuentas).
// perDay es bajo a propósito (sacar un turno lleva 5-10 mensajes): así hacen falta
// muchas cuentas para llenar el tope global y dejar al bot sin responder.
// allChatsPerDay 200: cada mensaje usa 1 a 6 llamadas y Gemini gratis da 500 por día.
export const LIMITS = { perMinute: 10, perDay: 30, allChatsPerDay: 200 };
export const TOO_FAST_REPLY = "Uy, vas muy rápido 😅 Esperá un minuto y seguimos.";
export const DAILY_LIMIT_REPLY = `Por hoy llegamos al límite de mensajes 🙏 Si necesitás algo urgente, pasá por el local (${business.address}). ¡Mañana seguimos!`;
export const BOT_LIMIT_REPLY = `Hoy tuve muchísimas consultas y no puedo responder más por ahora 🙏 Escribime más tarde o pasá por el local (${business.address}).`;

// Cuántos mensajes mandó el cliente en el último minuto y en las últimas 24 horas,
// y cuántos llegaron entre todos los clientes en 24 horas.
// Solo cuentan los que llegaron a la IA (los rechazados no se guardan).
async function recentCounts(chatId: string, now: number) {
  const mine = sql`${messages.chatId} = ${chatId}`;
  const [row] = await db
    .select({
      minute: sql<number>`coalesce(sum(case when ${mine} and ${messages.createdAt} > ${now - 60_000} then 1 else 0 end), 0)`,
      day: sql<number>`coalesce(sum(case when ${mine} then 1 else 0 end), 0)`,
      all: sql<number>`count(*)`,
    })
    .from(messages)
    .where(and(eq(messages.role, "user"), gt(messages.createdAt, now - 24 * 3_600_000)));
  return { minute: Number(row.minute), day: Number(row.day), all: Number(row.all) };
}

// La IA por defecto: Gemini con la clave de .env.local (se arma la primera vez que se usa).
let defaultAi: Ai | null = null;
function geminiFromEnv(): Ai {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("Falta GEMINI_API_KEY en .env.local");
  return (defaultAi ??= createGemini(key));
}

// Los últimos mensajes de la conversación, del más viejo al más nuevo.
async function recentHistory(chatId: string): Promise<Turn[]> {
  const rows = await db
    .select({ role: messages.role, text: messages.text })
    .from(messages)
    .where(eq(messages.chatId, chatId))
    .orderBy(desc(messages.createdAt), desc(messages.id))
    .limit(MEMORY);
  const history = rows.reverse();
  // La conversación tiene que empezar con el cliente (ej: el saludo de /start no cuenta).
  while (history[0]?.role === "bot") history.shift();
  return history;
}

function welcome(name: string | null): string {
  return `¡Hola${name ? ` ${name}` : ""}! 👋 Soy el asistente de ${business.name}. Te cuento precios y horarios, y te reservo un turno. ¿En qué te ayudo?`;
}

// Atajos del saludo: el cliente arranca sin tener que escribir.
export const MENU: Button[] = [
  { text: "📅 Sacar turno", action: "menu:turno" },
  { text: "💈 Precios e info", action: "menu:info" },
  { text: "🔎 Mi turno", action: "menu:mine" },
];
const MENU_BOOK_TEXT = "Quiero sacar un turno"; // "Sacar turno" sigue como si lo hubiera escrito

// "/start", "menu", "Menú", "menú 🙂"... (sin acentos ni mayúsculas).
export function isMenuRequest(text: string): boolean {
  const t = text.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return t === "/start" || /^menu\W*$/u.test(t);
}

export function infoText(): string {
  const services = business.services.map((s) => `• ${s.name}: $U ${s.price} (${s.minutes} min)`).join("\n");
  return `💈 ${business.name}\n${services}\n\n🕐 Abrimos ${business.hours}.\n📍 ${business.address}\n💳 Pagás con ${business.payment}.\n\n¿Te reservo un turno?`;
}

// Atajos que se contestan sin IA (datos fijos o de la base).
async function answerMenu(chatId: string, action: string, now: number): Promise<{ label: string; reply: string; effects: Effects }> {
  if (action === "menu:info") return { label: "💈 Precios e info", reply: infoText(), effects: {} };
  const [next] = await upcomingFor(chatId, now);
  const reply = next
    ? `Tenés turno de ${next.service} el ${when(next)}, a nombre de ${next.customerName}. Si querés cancelarlo, decime.`
    : "No tenés turnos reservados. ¿Te busco uno?";
  return { label: "🔎 Mi turno", reply, effects: {} };
}

const when = (b: Booking) => `${formatUy(b.startsAt).long} a las ${formatUy(b.startsAt).time}`;

// Aviso al dueño (su chat va en OWNER_CHAT_ID). Si falla, el cliente igual tiene su turno.
async function notifyOwner(send: Send, effects: Effects, ownerChatId: string | undefined) {
  if (!ownerChatId) return;
  const lines = [
    effects.booked && `📅 Nuevo turno: ${effects.booked.customerName} · ${effects.booked.service} · ${when(effects.booked)}`,
    effects.cancelled && `❌ Cancelado: ${effects.cancelled.customerName} · ${effects.cancelled.service} · ${when(effects.cancelled)}`,
    effects.confirmed && `✅ Confirmó: ${effects.confirmed.customerName} · ${effects.confirmed.service} · ${when(effects.confirmed)}`,
  ].filter(Boolean);
  if (lines.length) await send(ownerChatId, lines.join("\n")).catch((error) => console.error("No se pudo avisar al dueño:", error));
}

export async function handleIncoming(
  msg: Incoming,
  send: Send,
  {
    ai = geminiFromEnv,
    now = Date.now(),
    ownerChatId = process.env.OWNER_CHAT_ID,
    typing,
  }: { ai?: () => Ai; now?: number; ownerChatId?: string; typing?: (chatId: string) => Promise<void> } = {},
): Promise<"replied" | "duplicate"> {
  // Si el mensaje ya se procesó (Telegram lo reenvió), no se contesta de nuevo.
  const fresh = await db
    .insert(processedUpdates)
    .values({ id: msg.id, receivedAt: now })
    .onConflictDoNothing()
    .returning();
  if (fresh.length === 0) return "duplicate";

  // "📅 Sacar turno" sigue como si lo hubiera escrito (lo atiende la IA).
  if (msg.action === "menu:turno") msg = { ...msg, action: undefined, text: MENU_BOOK_TEXT };

  // Tocó un botón (recordatorio, propuesta o atajo del saludo): se resuelve sin IA.
  if (msg.action) {
    const answer = /^(book|change):/.test(msg.action) ? answerProposal : msg.action.startsWith("menu:") ? answerMenu : answerButton;
    const { label, reply, effects } = await answer(msg.chatId, msg.action, now);
    // El turno ya cambió en la base: al dueño se le avisa aunque falle la respuesta al cliente.
    try {
      await db.insert(messages).values({ chatId: msg.chatId, role: "user", text: label, createdAt: now });
      await send(msg.chatId, reply);
      await db.insert(messages).values({ chatId: msg.chatId, role: "bot", text: reply, createdAt: Date.now() });
    } finally {
      await notifyOwner(send, effects, ownerChatId);
    }
    return "replied";
  }

  if (msg.text === null) {
    await send(msg.chatId, "Por ahora solo entiendo mensajes de texto 🙂");
    return "replied";
  }
  // /id: para que el dueño sepa qué poner en OWNER_CHAT_ID.
  if (msg.text.trim() === "/id") {
    await send(msg.chatId, `Tu identificador de chat es: ${msg.chatId}`);
    return "replied";
  }

  // /start (al tocar "Iniciar") o "menú": saludo fijo con los botones, sin gastar la IA.
  const asksMenu = isMenuRequest(msg.text);
  let reply: string;
  let firstMessage = false; // primer mensaje del chat (en WhatsApp no hay "Iniciar"): también lleva el menú
  const effects: Effects = {};
  if (asksMenu) {
    // "menú" se guarda: cuenta como "el cliente escribió" para la ventana de 24 h de WhatsApp.
    // "/start" no (es el botón "Iniciar" de Telegram): así la charla con la IA empieza con el cliente.
    if (msg.text.trim() !== "/start") await db.insert(messages).values({ chatId: msg.chatId, role: "user", text: msg.text, createdAt: now });
    reply = welcome(msg.name);
  } else {
    const counts = await recentCounts(msg.chatId, now);
    if (counts.day >= LIMITS.perDay || counts.minute >= LIMITS.perMinute) {
      await send(msg.chatId, counts.day >= LIMITS.perDay ? DAILY_LIMIT_REPLY : TOO_FAST_REPLY);
      return "replied"; // no se guarda ni se llama a la IA
    }
    if (counts.all >= LIMITS.allChatsPerDay) {
      await send(msg.chatId, BOT_LIMIT_REPLY);
      await alertOwner(send, "ai-cap", `El bot llegó al tope de ${LIMITS.allChatsPerDay} mensajes a la IA en 24 horas y está respondiendo un mensaje fijo. Si es normal, subí LIMITS.allChatsPerDay; si no, puede ser abuso.`, { now, ownerChatId });
      return "replied";
    }
    firstMessage = !(await db.select({ id: messages.id }).from(messages).where(eq(messages.chatId, msg.chatId)).limit(1)).length;
    await db.insert(messages).values({ chatId: msg.chatId, role: "user", text: msg.text, createdAt: now });
    // "Escribiendo…" mientras piensa la IA (si falla, no importa).
    typing?.(msg.chatId).catch(() => {});
    try {
      reply = await ai()(systemPrompt(now), await recentHistory(msg.chatId), bookingTools(msg.chatId, effects, now));
    } catch (error) {
      if (!(error instanceof AiUnavailable)) {
        console.error("Error de la IA:", error);
        await alertOwner(send, "ai-error", "La IA dio un error inesperado y el bot respondió \"probá en un minuto\". Revisá los logs de Vercel (puede ser la clave de Gemini o un cambio del modelo).", { now, ownerChatId });
      }
      if (!effects.proposal && !effects.cancelled) {
        await send(msg.chatId, BUSY_REPLY);
        return "replied"; // no se guarda: no es parte de la charla
      }
      // La IA falló DESPUÉS de armar la propuesta o cancelar: se responde igual, sin IA.
      reply = effects.cancelled ? `Listo, cancelé tu turno de ${effects.cancelled.service} del ${when(effects.cancelled)}.` : "";
    }
  }

  // Si la IA armó una propuesta, el cliente ve el resumen escrito por el código
  // (no el texto de la IA) con los botones para confirmar.
  const buttons = effects.proposal?.buttons ?? (asksMenu || firstMessage ? MENU : undefined);
  if (effects.proposal) reply = (effects.cancelled ? `Listo, cancelé tu turno de ${effects.cancelled.service} del ${when(effects.cancelled)}.\n\n` : "") + effects.proposal.text;
  await send(msg.chatId, reply, buttons);
  await db.insert(messages).values({ chatId: msg.chatId, role: "bot", text: reply, createdAt: Date.now() });
  await notifyOwner(send, effects, ownerChatId);
  return "replied";
}
