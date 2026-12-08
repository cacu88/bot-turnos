import { after } from "next/server";
import { handleIncoming } from "@/lib/bot";
import { isFromTelegram, parseUpdate, sendMessage } from "@/lib/telegram";

// Telegram llama acá con cada mensaje nuevo (webhook).
// Se le contesta "recibido" enseguida y el mensaje se procesa después (after):
// si tardáramos, Telegram pensaría que falló y lo reenviaría.
// Tiempo máximo para procesar un mensaje (la IA y las herramientas, dentro de after()).
export const maxDuration = 60;

export async function POST(request: Request) {
  if (!isFromTelegram(request.headers)) return new Response("No autorizado", { status: 401 });

  const msg = parseUpdate(await request.json().catch(() => null));
  if (msg) {
    after(() =>
      handleIncoming(msg, sendMessage).catch((error) => console.error("Error procesando mensaje", msg.id, error)),
    );
  }
  return new Response("ok");
}
