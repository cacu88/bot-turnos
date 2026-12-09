import { after } from "next/server";
import { alertOwner } from "@/lib/alerts";
import { handleIncoming } from "@/lib/bot";
import { sendToChat } from "@/lib/channels";
import { isFromWhatsApp, parseWhatsApp, sendWhatsAppTyping, verifyWebhook } from "@/lib/whatsapp";
import { checkWhatsAppQuota } from "@/lib/whatsapp-quota";

// Meta llama acá con cada mensaje de WhatsApp (webhook). Igual que con Telegram:
// se contesta "recibido" enseguida y el mensaje se procesa después (after).
export const maxDuration = 60;

// Verificación del webhook: Meta la hace una vez, al configurarlo en su panel.
export async function GET(request: Request) {
  const challenge = verifyWebhook(new URL(request.url).searchParams);
  return challenge !== null ? new Response(challenge) : new Response("No autorizado", { status: 403 });
}

export async function POST(request: Request) {
  // La firma se calcula sobre los bytes exactos que llegaron: se leen tal cual antes de convertirlos.
  const raw = Buffer.from(await request.arrayBuffer());
  if (!isFromWhatsApp(raw, request.headers.get("x-hub-signature-256"))) return new Response("No autorizado", { status: 401 });

  let body: unknown = null;
  try {
    body = JSON.parse(raw.toString("utf8"));
  } catch {
    return new Response("ok"); // basura firmada: no hay nada que procesar
  }
  const incoming = parseWhatsApp(body);
  if (incoming.length) {
    after(async () => {
      for (const msg of incoming) {
        try {
          await handleIncoming(msg, sendToChat, { typing: () => sendWhatsAppTyping(msg.id) });
        } catch (error) {
          console.error("Error procesando mensaje", msg.id, error);
          await alertOwner(sendToChat, "bot-error", "Falló el procesamiento de un mensaje: puede que un cliente no haya recibido respuesta. Revisá los logs de Vercel.");
        }
      }
      await checkWhatsAppQuota(sendToChat).catch((error) => console.error("Cupo de WhatsApp:", error));
    });
  }
  return new Response("ok");
}
