import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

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
  (t) => [
    index("messages_chat_idx").on(t.chatId, t.createdAt),
    index("messages_created_idx").on(t.createdAt), // tope global y limpieza diaria
  ],
);

// Turnos reservados. Un solo profesional: dos turnos activos no pueden
// empezar a la misma hora (lo asegura la base, aunque lleguen a la vez).
export const appointments = sqliteTable(
  "appointments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    chatId: text("chat_id").notNull(), // quién lo reservó (para que solo él lo cancele)
    customerName: text("customer_name").notNull(),
    service: text("service").notNull(),
    startsAt: integer("starts_at").notNull(), // ms UTC
    endsAt: integer("ends_at").notNull(),
    createdAt: integer("created_at").notNull(),
    cancelledAt: integer("cancelled_at"),
    reminderSentAt: integer("reminder_sent_at"), // recordatorio del día anterior (null = no se mandó)
    confirmedAt: integer("confirmed_at"), // el cliente tocó "Confirmo"
  },
  (t) => [
    uniqueIndex("appointments_start_active").on(t.startsAt).where(sql`${t.cancelledAt} is null`),
    index("appointments_chat_idx").on(t.chatId),
  ],
);

// Reservas propuestas que esperan que el cliente toque "✅ Reservar".
// La IA no reserva: arma la propuesta, y el turno se guarda recién con el botón.
export const pendingBookings = sqliteTable(
  "pending_bookings",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    chatId: text("chat_id").notNull(),
    date: text("date").notNull(), // YYYY-MM-DD
    time: text("time").notNull(), // HH:MM
    service: text("service").notNull(),
    customerName: text("customer_name").notNull(),
    createdAt: integer("created_at").notNull(),
    closedAt: integer("closed_at"), // usada, cambiada o reemplazada por otra (null = sigue abierta)
  },
  (t) => [index("pending_bookings_chat_idx").on(t.chatId)],
);

// Días que el local no abre aunque sea día hábil (feriados, vacaciones).
// Los carga el dueño desde el panel; la agenda no ofrece horarios esos días.
export const blockedDays = sqliteTable("blocked_days", {
  date: text("date").primaryKey(), // YYYY-MM-DD
  reason: text("reason"),
  createdAt: integer("created_at").notNull(),
});

// Intentos fallidos de entrar al panel (para trabar a quien prueba contraseñas en serie).
export const loginFailures = sqliteTable(
  "login_failures",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    at: integer("at").notNull(),
    ipHash: text("ip_hash").notNull().default(""), // hash de la IP: se compara sin guardar la IP real
  },
  (t) => [index("login_failures_ip_idx").on(t.ipHash, t.at)],
);

// Último aviso al dueño de cada tipo de problema ("ai-error", "ai-cap"...):
// así se le avisa como mucho una vez por hora, no con cada mensaje.
export const ownerAlerts = sqliteTable("owner_alerts", {
  kind: text("kind").primaryKey(),
  sentAt: integer("sent_at").notNull(),
});
