import { z } from "zod";
import type { Incoming } from "./bot.ts";

// Adaptador de Telegram: traduce lo que manda Telegram a un mensaje "genérico"
// (Incoming) y manda las respuestas. El resto del bot no sabe que existe
// Telegram: para sumar WhatsApp alcanza con otro adaptador como este.

const API = "https://api.telegram.org";

// Solo validamos lo que usamos. Otros tipos de "update" (ediciones, botones...)
// no tienen `message` y se ignoran.
const updateSchema = z.object({
  update_id: z.number().int(),
  message: z
    .object({
      chat: z.object({ id: z.number() }),
      text: z.string().max(4096).optional(),
      from: z.object({ first_name: z.string().optional() }).optional(),
    })
    .optional(),
});

export function parseUpdate(body: unknown): Incoming | null {
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success || !parsed.data.message) return null;
  const m = parsed.data.message;
  return {
    id: `telegram:${parsed.data.update_id}`,
    chatId: `telegram:${m.chat.id}`,
    text: m.text ?? null, // null = foto, audio, sticker...
    name: m.from?.first_name ?? null,
  };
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
export async function sendMessage(chatId: string, text: string): Promise<void> {
  await call("sendMessage", { chat_id: chatId.replace(/^telegram:/, ""), text });
}

// Solo para desarrollo (scripts/poll.ts): pide los mensajes nuevos a Telegram
// en vez de esperar que lleguen al servidor. Espera hasta 30 s si no hay nada.
export async function getUpdates(offset: number): Promise<unknown[]> {
  return call<unknown[]>("getUpdates", { offset, timeout: 30 });
}

export async function deleteWebhook(): Promise<void> {
  await call("deleteWebhook", {});
}

// Producción: Telegram manda cada mensaje a esta URL, con el secreto en un header.
export async function setWebhook(url: string, secret: string): Promise<void> {
  await call("setWebhook", { url, secret_token: secret, allowed_updates: ["message"], drop_pending_updates: true });
}

export type WebhookInfo = { url: string; pending_update_count: number; last_error_message?: string; last_error_date?: number };
export async function getWebhookInfo(): Promise<WebhookInfo> {
  return call<WebhookInfo>("getWebhookInfo", {});
}
