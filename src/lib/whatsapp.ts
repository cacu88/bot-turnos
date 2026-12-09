import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Button, Incoming } from "./bot.ts";

// Adaptador de WhatsApp (API oficial de Meta, "Cloud API"). Igual que telegram.ts:
// traduce lo que llega al formato del bot y manda las respuestas. Todo con fetch.
//
// Regla de WhatsApp: el bot solo puede escribir libremente dentro de las 24 horas
// desde el último mensaje del cliente. Fuera de eso hacen falta plantillas pagas,
// así que el bot nunca escribe primero por WhatsApp (ver channels.ts).

const GRAPH = () => `https://graph.facebook.com/${process.env.WHATSAPP_GRAPH_VERSION || "v27.0"}`;
const MAX_BUTTONS = 3; // límites de Meta para los botones de respuesta
const MAX_TITLE = 20;
const MAX_BODY_WITH_BUTTONS = 1024;
const MAX_TEXT = 4096;

// Solo validamos lo que usamos: mensajes de texto, botones tocados y el nombre del perfil.
const messageSchema = z.object({
  id: z.string(), // "wamid...": único por mensaje (para no contestar dos veces)
  from: z.string(), // número del cliente, sin "+"
  type: z.string(),
  text: z.object({ body: z.string() }).optional(),
  interactive: z.object({ type: z.string(), button_reply: z.object({ id: z.string() }).optional() }).optional(),
});
const webhookSchema = z.object({
  object: z.literal("whatsapp_business_account"),
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          value: z.object({
            contacts: z.array(z.object({ wa_id: z.string(), profile: z.object({ name: z.string().optional() }).optional() })).optional(),
            // Cada mensaje se valida por separado: uno raro no hace perder los demás.
            // Sin messages = avisos de "entregado/leído": se ignoran.
            messages: z.array(z.unknown()).optional(),
          }),
        }),
      ),
    }),
  ),
});

// Un aviso de Meta puede traer varios mensajes juntos.
export function parseWhatsApp(body: unknown): Incoming[] {
  const parsed = webhookSchema.safeParse(body);
  if (!parsed.success) return [];
  return parsed.data.entry.flatMap((e) =>
    e.changes.flatMap(({ value }) =>
      (value.messages ?? []).flatMap((raw): Incoming[] => {
        const parsed = messageSchema.safeParse(raw);
        if (!parsed.success) {
          console.error("Mensaje de WhatsApp con formato inesperado:", parsed.error.message);
          return [];
        }
        const m = parsed.data;
        const name = value.contacts?.find((c) => c.wa_id === m.from)?.profile?.name?.trim().split(" ")[0] || null;
        const base = { id: `whatsapp:${m.id}`, chatId: `whatsapp:${m.from}`, name };
        const action = m.type === "interactive" ? m.interactive?.button_reply?.id : undefined;
        if (action) return [{ ...base, text: null, action }];
        return [{ ...base, text: m.type === "text" ? (m.text?.body ?? null) : null }]; // null = foto, audio, sticker...
      }),
    ),
  );
}

// ¿El aviso viene de Meta? Meta firma el cuerpo con el "App Secret" de la app
// (header X-Hub-Signature-256). Sin secreto configurado, no se acepta nada.
export function isFromWhatsApp(rawBody: string | Buffer, signature: string | null, secret = process.env.WHATSAPP_APP_SECRET): boolean {
  if (!secret || !signature?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(rawBody).digest("hex"));
  const received = Buffer.from(signature.slice("sha256=".length));
  return expected.length === received.length && timingSafeEqual(expected, received);
}

// Al configurar el webhook, Meta lo verifica con un GET: hay que devolver el "challenge"
// solo si el token coincide con el que pusimos en el panel de Meta.
export function verifyWebhook(params: URLSearchParams, verifyToken = process.env.WHATSAPP_VERIFY_TOKEN): string | null {
  const ok = Boolean(verifyToken) && params.get("hub.mode") === "subscribe" && params.get("hub.verify_token") === verifyToken;
  return ok ? params.get("hub.challenge") : null;
}

// Corta un texto a `max` caracteres sin partir un emoji al medio.
function cut(text: string, max: number): string {
  const chars = Array.from(text);
  return chars.length <= max ? text : chars.slice(0, max - 1).join("") + "…";
}

// Lo que se le manda a Meta. Separado del envío para poder probarlo sin internet.
export function whatsappPayload(chatId: string, text: string, buttons?: Button[]) {
  const to = chatId.replace(/^whatsapp:/, "");
  if (!buttons?.length) return { messaging_product: "whatsapp", to, type: "text", text: { body: cut(text, MAX_TEXT) } };
  return {
    messaging_product: "whatsapp",
    to,
    type: "interactive",
    interactive: {
      type: "button",
      body: { text: cut(text, MAX_BODY_WITH_BUTTONS) },
      action: { buttons: buttons.slice(0, MAX_BUTTONS).map((b) => ({ type: "reply", reply: { id: b.action, title: cut(b.text, MAX_TITLE) } })) },
    },
  };
}

async function graph(body: unknown, fetcher: typeof fetch = fetch): Promise<void> {
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const token = process.env.WHATSAPP_TOKEN;
  if (!phoneId || !token) throw new Error("Faltan WHATSAPP_PHONE_NUMBER_ID o WHATSAPP_TOKEN");
  const res = await fetcher(`${GRAPH()}/${phoneId}/messages`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const json = (await res.json().catch(() => null)) as { error?: { message?: string; code?: number } } | null;
    throw new Error(`WhatsApp ${res.status}: ${json?.error?.message ?? "error"} (código ${json?.error?.code ?? "?"})`);
  }
}

export async function sendWhatsApp(chatId: string, text: string, buttons?: Button[], fetcher?: typeof fetch): Promise<void> {
  await graph(whatsappPayload(chatId, text, buttons), fetcher);
}

// Marca el mensaje del cliente como leído (✓✓ azul) y muestra "escribiendo…" mientras piensa la IA.
export async function sendWhatsAppTyping(incomingId: string, fetcher?: typeof fetch): Promise<void> {
  await graph({ messaging_product: "whatsapp", status: "read", message_id: incomingId.replace(/^whatsapp:/, ""), typing_indicator: { type: "text" } }, fetcher);
}
