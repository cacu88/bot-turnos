// Bot en tu Mac, sin publicar nada: le pregunta a Telegram por los mensajes
// nuevos ("long polling") y los procesa igual que el servidor.
// Uso: npm run bot:local   (Ctrl+C para cortar)
import { handleIncoming } from "../src/lib/bot.ts";
import { ackButton, clearButtons, deleteWebhook, getUpdates, getWebhookInfo, parseUpdate, sendMessage, sendTyping } from "../src/lib/telegram.ts";

// Telegram no deja usar las dos formas a la vez. Si el bot está publicado
// (tiene webhook), arrancar acá lo desconectaría de producción: se frena.
const { url } = await getWebhookInfo();
if (url && !process.argv.includes("--force")) {
  console.error(`⛔ Este bot está publicado (${url}).
Si lo arrancás acá, deja de responder en producción.
- Para probar en tu Mac, usá otro bot de prueba (otro token en .env.local).
- Si igual querés: npm run bot:local -- --force (y después volvé a correr npm run prod:webhook).`);
  process.exit(1);
}
await deleteWebhook();
console.log("🤖 Bot escuchando. Escribile en Telegram (Ctrl+C para cortar).");

let offset = 0;
for (;;) {
  try {
    const updates = await getUpdates(offset);
    for (const raw of updates) {
      offset = Math.max(offset, (raw as { update_id: number }).update_id + 1);
      const msg = parseUpdate(raw);
      if (!msg) continue;
      if (msg.action) await ackButton(raw);
      const result = await handleIncoming(msg, sendMessage, { typing: sendTyping });
      if (msg.action) await clearButtons(raw);
      console.log(`${result === "replied" ? "↩️" : "⏭️ repetido"} ${msg.name ?? msg.chatId}: ${msg.action ? `[botón ${msg.action}]` : (msg.text ?? "(no es texto)")}`);
    }
  } catch (error) {
    console.error("Error:", error instanceof Error ? error.message : error);
    await new Promise((r) => setTimeout(r, 5000));
  }
}
