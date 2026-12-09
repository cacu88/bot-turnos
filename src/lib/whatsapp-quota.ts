import { and, eq, gte, like, sql } from "drizzle-orm";
import { db } from "../db/index.ts";
import { messages } from "../db/schema.ts";
import { alertOwner } from "./alerts.ts";

// Meta regala 1.000 mensajes de atención por mes y por número. Sin tarjeta cargada
// no cobra: pasado eso, deja de entregarlos hasta el mes siguiente. Avisamos antes.
export const WHATSAPP_FREE_PER_MONTH = 1000;
export const WHATSAPP_WARN_AT = 800;

// Respuestas del bot por WhatsApp en el mes (calendario UTC, como factura Meta).
// Es aproximado: los avisos fijos (límites, "solo entiendo texto") no se guardan en la charla.
export async function whatsappSentThisMonth(now = Date.now()): Promise<number> {
  const d = new Date(now);
  const monthStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  const [row] = await db
    .select({ count: sql<number>`count(*)` })
    .from(messages)
    .where(and(eq(messages.role, "bot"), like(messages.chatId, "whatsapp:%"), gte(messages.createdAt, monthStart)));
  return Number(row.count);
}

type SendText = (chatId: string, text: string) => Promise<void>;

// Un aviso por mes (el tipo de aviso lleva el mes, y se repite como mucho cada 40 días).
export async function checkWhatsAppQuota(send: SendText, now = Date.now()): Promise<void> {
  const sent = await whatsappSentThisMonth(now);
  if (sent < WHATSAPP_WARN_AT) return;
  const month = new Date(now).toISOString().slice(0, 7);
  await alertOwner(
    send,
    `whatsapp-quota-${month}`,
    `WhatsApp: el bot ya mandó unos ${sent} de los ${WHATSAPP_FREE_PER_MONTH} mensajes gratis de este mes. Pasado el límite, Meta deja de entregarlos hasta el mes que viene (sin tarjeta cargada no cobra nada).`,
    { now, everyMs: 40 * 86_400_000 },
  );
}
