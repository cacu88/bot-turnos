import { desc, eq } from "drizzle-orm";
import { db } from "../db/index.ts";
import { messages, processedUpdates } from "../db/schema.ts";
import { AiUnavailable, type Ai, type Turn } from "./ai.ts";
import { business, systemPrompt } from "./business.ts";
import { createGemini } from "./gemini.ts";

// El corazón del bot, sin saber de qué canal viene el mensaje ni qué IA responde.

export type Incoming = {
  id: string; // único por canal, ej: "telegram:123" (para no contestar dos veces)
  chatId: string;
  text: string | null; // null = no es texto (foto, audio, sticker...)
  name: string | null;
};

export type Send = (chatId: string, text: string) => Promise<void>;

const MEMORY = 10; // cuántos mensajes de la conversación ve la IA
export const BUSY_REPLY = "Uy, estoy con mucha demanda en este momento 🙏 ¿Me escribís de nuevo en un minuto?";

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
  return `¡Hola${name ? ` ${name}` : ""}! 👋 Soy el asistente de ${business.name}. Te puedo contar precios y horarios, y ayudarte a sacar turno. ¿En qué te ayudo?`;
}

export async function handleIncoming(
  msg: Incoming,
  send: Send,
  { ai = geminiFromEnv, now = Date.now() }: { ai?: () => Ai; now?: number } = {},
): Promise<"replied" | "duplicate"> {
  // Si el mensaje ya se procesó (Telegram lo reenvió), no se contesta de nuevo.
  const fresh = await db
    .insert(processedUpdates)
    .values({ id: msg.id, receivedAt: now })
    .onConflictDoNothing()
    .returning();
  if (fresh.length === 0) return "duplicate";

  if (msg.text === null) {
    await send(msg.chatId, "Por ahora solo entiendo mensajes de texto 🙂");
    return "replied";
  }

  // /start (al tocar "Iniciar"): saludo fijo, sin gastar la IA.
  let reply: string;
  if (msg.text.trim() === "/start") {
    reply = welcome(msg.name);
  } else {
    await db.insert(messages).values({ chatId: msg.chatId, role: "user", text: msg.text, createdAt: now });
    try {
      reply = await ai()(systemPrompt(), await recentHistory(msg.chatId));
    } catch (error) {
      if (!(error instanceof AiUnavailable)) console.error("Error de la IA:", error);
      await send(msg.chatId, BUSY_REPLY);
      return "replied"; // no se guarda: no es parte de la charla
    }
  }

  await send(msg.chatId, reply);
  await db.insert(messages).values({ chatId: msg.chatId, role: "bot", text: reply, createdAt: Date.now() });
  return "replied";
}
