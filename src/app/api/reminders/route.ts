import { alertOwner } from "@/lib/alerts";
import { purgeOld } from "@/lib/cleanup";
import { sendReminders } from "@/lib/reminders";
import { canStartChat, sendToChat } from "@/lib/channels";

// Vercel llama acá una vez por día (vercel.json → crons, 21:00 UTC = 18:00 de Uruguay):
// se manda el recordatorio a todos los que tienen turno mañana y se borran datos viejos.
// Vercel manda CRON_SECRET en el header: sin él, nadie más puede dispararlo.
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("No autorizado", { status: 401 });
  }
  const reminders = await sendReminders(sendToChat, Date.now(), { canReach: canStartChat }).catch(async (error) => {
    console.error("Recordatorios:", error);
    await alertOwner(sendToChat, "reminders-error", "No se pudieron mandar los recordatorios de hoy. Revisá los logs de Vercel.");
    return null;
  });
  if (reminders?.failed) {
    await alertOwner(sendToChat, "reminders-failed", `No se pudieron mandar ${reminders.failed} recordatorio(s) de hoy (se mandaron ${reminders.sent}).`);
  }
  const purged = await purgeOld().catch((error) => {
    console.error("Limpieza:", error);
    return null;
  });
  console.log("Recordatorios:", reminders, "Limpieza:", purged);
  return Response.json({ reminders, purged });
}
