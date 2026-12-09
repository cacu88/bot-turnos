import { after } from "next/server";
import { alertOwner } from "@/lib/alerts";
import { handleIncoming } from "@/lib/bot";
import { sendToChat } from "@/lib/channels";
import { ackButton, clearButtons, isFromTelegram, parseUpdate, sendTyping } from "@/lib/telegram";

// Telegram llama acá con cada mensaje nuevo (webhook).
// Se le contesta "recibido" enseguida y el mensaje se procesa después (after):
// si tardáramos, Telegram pensaría que falló y lo reenviaría.
// Tiempo máximo para procesar un mensaje (la IA y las herramientas, dentro de after()).
export const maxDuration = 60;

export async function POST(request: Request) {
  if (!isFromTelegram(request.headers)) return new Response("No autorizado", { status: 401 });

  const body = await request.json().catch(() => null);
  const msg = parseUpdate(body);
  if (msg) {
    after(async () => {
      if (msg.action) await ackButton(body);
      try {
        await handleIncoming(msg, sendToChat, { typing: sendTyping });
        if (msg.action) await clearButtons(body);
      } catch (error) {
        console.error("Error procesando mensaje", msg.id, error);
        await alertOwner(sendToChat, "bot-error", "Falló el procesamiento de un mensaje: puede que un cliente no haya recibido respuesta. Revisá los logs de Vercel.");
      }
    });
  }
  return new Response("ok");
}
