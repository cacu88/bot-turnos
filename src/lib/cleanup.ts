import { lt } from "drizzle-orm";
import { db } from "../db/index.ts";
import { loginFailures, messages, pendingBookings, processedUpdates } from "../db/schema.ts";

const DAY = 86_400_000;

// Cuánto se guarda cada cosa. Los turnos no se borran: son el historial del negocio.
export const KEEP = {
  messages: 30 * DAY, // conversaciones (privacidad: no guardar charlas para siempre)
  processedUpdates: 7 * DAY, // solo sirven para no contestar dos veces (Telegram reenvía en minutos)
  pendingBookings: 7 * DAY, // propuestas: vencen a las 2 horas
  loginFailures: DAY, // el bloqueo del login mira los últimos 15 minutos
};

// Se corre una vez por día (con los recordatorios). Devuelve cuántas filas borró de cada tabla.
export async function purgeOld(now = Date.now()) {
  const [m, u, p, l] = await Promise.all([
    db.delete(messages).where(lt(messages.createdAt, now - KEEP.messages)),
    db.delete(processedUpdates).where(lt(processedUpdates.receivedAt, now - KEEP.processedUpdates)),
    db.delete(pendingBookings).where(lt(pendingBookings.createdAt, now - KEEP.pendingBookings)),
    db.delete(loginFailures).where(lt(loginFailures.at, now - KEEP.loginFailures)),
  ]);
  return { messages: m.rowsAffected, processedUpdates: u.rowsAffected, pendingBookings: p.rowsAffected, loginFailures: l.rowsAffected };
}
