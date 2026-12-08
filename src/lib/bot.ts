import { db } from "../db/index.ts";
import { messages, processedUpdates } from "../db/schema.ts";

// El corazón del bot, sin saber de qué canal viene el mensaje.

export type Incoming = {
  id: string; // único por canal, ej: "telegram:123" (para no contestar dos veces)
  chatId: string;
  text: string | null; // null = no es texto (foto, audio, sticker...)
  name: string | null;
};

export type Send = (chatId: string, text: string) => Promise<void>;

// Por ahora repite el mensaje. En el paso siguiente, acá entra la IA.
export async function answer(msg: Incoming & { text: string }): Promise<string> {
  return `${msg.name ? `${msg.name}, me` : "Me"} escribiste: "${msg.text}"`;
}

export async function handleIncoming(msg: Incoming, send: Send, now = Date.now()): Promise<"replied" | "duplicate"> {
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

  await db.insert(messages).values({ chatId: msg.chatId, role: "user", text: msg.text, createdAt: now });
  const reply = await answer({ ...msg, text: msg.text });
  await send(msg.chatId, reply);
  await db.insert(messages).values({ chatId: msg.chatId, role: "bot", text: reply, createdAt: Date.now() });
  return "replied";
}
