import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Mensajes que ya procesamos. Telegram reenvía un mensaje si tardamos en
// responderle: con esto cada uno se contesta una sola vez.
export const processedUpdates = sqliteTable("processed_updates", {
  id: text("id").primaryKey(), // "telegram:123", "whatsapp:wamid..."
  receivedAt: integer("received_at").notNull(),
});

// Historial de cada conversación (para que la IA recuerde lo que se habló).
export const messages = sqliteTable(
  "messages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    chatId: text("chat_id").notNull(), // texto: así sirve igual para Telegram y WhatsApp
    role: text("role", { enum: ["user", "bot"] }).notNull(),
    text: text("text").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("messages_chat_idx").on(t.chatId, t.createdAt)],
);
