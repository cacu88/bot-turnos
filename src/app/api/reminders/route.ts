import { sendReminders } from "@/lib/reminders";
import { sendMessage } from "@/lib/telegram";

// Vercel llama acá una vez por día (vercel.json → crons, 21:00 UTC = 18:00 de Uruguay)
// y se manda el recordatorio a todos los que tienen turno mañana.
// Vercel manda CRON_SECRET en el header: sin él, nadie más puede dispararlo.
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("No autorizado", { status: 401 });
  }
  const result = await sendReminders(sendMessage);
  console.log("Recordatorios:", result);
  return Response.json(result);
}
