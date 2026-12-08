import { z } from "zod";
import type { Button, Incoming } from "./bot.ts";

// Adaptador de Telegram: traduce lo que manda Telegram a un mensaje "genérico"
// (Incoming) y manda las respuestas. El resto del bot no sabe que existe
// Telegram: para sumar WhatsApp alcanza con otro adaptador como este.

const API = "https://api.telegram.org";
const UPDATES = ["message", "callback_query"]; // lo que le pedimos a Telegram que nos mande

// Solo validamos lo que usamos: mensajes y botones tocados (callback_query).
// Otros tipos de "update" (ediciones, etc.) se ignoran.
const from = z.object({ first_name: z.string().optional() }).optional();
const updateSchema = z.object({
  update_id: z.number().int(),
  message: z
    .object({
      chat: z.object({ id: z.number() }),
      text: z.string().max(4096).optional(),
      from,
    })
    .optional(),
  callback_query: z
    .object({
      id: z.string(),
      data: z.string().max(64).optional(),
      from,
      message: z.object({ chat: z.object({ id: z.number() }), message_id: z.number() }).optional(),
    })
    .optional(),
});

export function parseUpdate(body: unknown): Incoming | null {
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) return null;
  const { update_id, message: m, callback_query: cb } = parsed.data;
  if (m) {
    return {
      id: `telegram:${update_id}`,
      chatId: `telegram:${m.chat.id}`,
      text: m.text ?? null, // null = foto, audio, sticker...
      name: m.from?.first_name ?? null,
    };
  }
  if (cb?.message && cb.data) {
    return { id: `telegram:${update_id}`, chatId: `telegram:${cb.message.chat.id}`, text: null, name: cb.from?.first_name ?? null, action: cb.data };
  }
  return null;
}

// Al tocar un botón, Telegram espera que se lo "atienda" enseguida (si no, queda girando).
export async function ackButton(body: unknown): Promise<void> {
  const cb = updateSchema.safeParse(body).data?.callback_query;
  if (cb) await call("answerCallbackQuery", { callback_query_id: cb.id }).catch(() => {});
}

// Después de procesar el toque (no antes: si algo falla, los botones quedan para reintentar)
// se le sacan al mensaje para que no se toquen dos veces.
export async function clearButtons(body: unknown): Promise<void> {
  const message = updateSchema.safeParse(body).data?.callback_query?.message;
  if (message) {
    await call("editMessageReplyMarkup", { chat_id: message.chat.id, message_id: message.message_id }).catch(() => {});
  }
}

// ¿El pedido viene de Telegram? Solo Telegram conoce el secreto (se lo pasamos
// al registrar el webhook). Sin secreto configurado, no se acepta nada.
export function isFromTelegram(headers: Headers, secret = process.env.TELEGRAM_WEBHOOK_SECRET): boolean {
  return Boolean(secret) && headers.get("x-telegram-bot-api-secret-token") === secret;
}

function token(): string {
  const t = process.env.TELEGRAM_BOT_TOKEN;
  if (!t) throw new Error("Falta TELEGRAM_BOT_TOKEN en .env.local");
  return t;
}

async function call<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${API}/bot${token()}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { ok: boolean; result: T; description?: string };
  if (!json.ok) throw new Error(`Telegram ${method}: ${json.description ?? res.status}`);
  return json.result;
}

// chatId viene como "telegram:123": Telegram quiere solo el número.
// Hasta 2 botones van en una fila; más de 2, uno por fila (en el celular no se cortan).
export async function sendMessage(chatId: string, text: string, buttons?: Button[]): Promise<void> {
  const keys = buttons?.map((b) => ({ text: b.text, callback_data: b.action })) ?? [];
  await call("sendMessage", {
    chat_id: chatId.replace(/^telegram:/, ""),
    text,
    ...(keys.length && { reply_markup: { inline_keyboard: keys.length > 2 ? keys.map((k) => [k]) : [keys] } }),
  });
}

// "Escribiendo…" arriba del chat mientras piensa la IA (dura unos 5 segundos o hasta que llega la respuesta).
export async function sendTyping(chatId: string): Promise<void> {
  await call("sendChatAction", { chat_id: chatId.replace(/^telegram:/, ""), action: "typing" });
}

// Solo para desarrollo (scripts/poll.ts): pide los mensajes nuevos a Telegram
// en vez de esperar que lleguen al servidor. Espera hasta 30 s si no hay nada.
export async function getUpdates(offset: number): Promise<unknown[]> {
  return call<unknown[]>("getUpdates", { offset, timeout: 30, allowed_updates: UPDATES });
}

export async function deleteWebhook(): Promise<void> {
  await call("deleteWebhook", {});
}

// Producción: Telegram manda cada mensaje a esta URL, con el secreto en un header.
export async function setWebhook(url: string, secret: string): Promise<void> {
  await call("setWebhook", { url, secret_token: secret, allowed_updates: UPDATES, drop_pending_updates: true });
}

export type WebhookInfo = { url: string; pending_update_count: number; last_error_message?: string; last_error_date?: number };
export async function getWebhookInfo(): Promise<WebhookInfo> {
  return call<WebhookInfo>("getWebhookInfo", {});
}
