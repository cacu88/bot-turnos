import { and, eq, lte } from "drizzle-orm";
import { db } from "../db/index.ts";
import { ownerAlerts } from "../db/schema.ts";

type SendText = (chatId: string, text: string) => Promise<void>;

export const ALERT_EVERY_MS = 3_600_000; // un aviso por hora de cada tipo

// Le avisa al dueño por su chat (OWNER_CHAT_ID) que algo anda mal.
// Si ya se avisó lo mismo en la última hora, no repite. Nunca tira error:
// es un aviso, no puede romper la respuesta al cliente.
export async function alertOwner(
  send: SendText,
  kind: string,
  text: string,
  {
    now = Date.now(),
    ownerChatId = process.env.OWNER_CHAT_ID,
    everyMs = ALERT_EVERY_MS,
  }: { now?: number; ownerChatId?: string; everyMs?: number } = {},
): Promise<boolean> {
  if (!ownerChatId) return false;
  try {
    // "Reserva" el aviso en la base: si dos mensajes fallan a la vez, avisa uno solo.
    const claimed = await db
      .insert(ownerAlerts)
      .values({ kind, sentAt: now })
      .onConflictDoUpdate({ target: ownerAlerts.kind, set: { sentAt: now }, setWhere: lte(ownerAlerts.sentAt, now - everyMs) })
      .returning();
    if (claimed.length === 0) return false;
  } catch (error) {
    console.error("No se pudo registrar el aviso al dueño:", kind, error);
    return false;
  }
  try {
    await send(ownerChatId, `⚠️ ${text}`);
    return true;
  } catch (error) {
    console.error("No se pudo avisar al dueño del problema:", kind, error);
    // No llegó: se libera para que el próximo problema vuelva a intentar avisar.
    await db
      .delete(ownerAlerts)
      .where(and(eq(ownerAlerts.kind, kind), eq(ownerAlerts.sentAt, now)))
      .catch(() => {});
    return false;
  }
}
