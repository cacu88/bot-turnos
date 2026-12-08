// Bot en tu Mac, sin publicar nada: le pregunta a Telegram por los mensajes
// nuevos ("long polling") y los procesa igual que el servidor.
// Uso: npm run bot:local   (Ctrl+C para cortar)
import { handleIncoming } from "../src/lib/bot.ts";
import { deleteWebhook, getUpdates, parseUpdate, sendMessage } from "../src/lib/telegram.ts";

// Telegram no deja usar las dos formas a la vez: se apaga el webhook (si había).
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
      const result = await handleIncoming(msg, sendMessage);
      console.log(`${result === "replied" ? "↩️" : "⏭️ repetido"} ${msg.name ?? msg.chatId}: ${msg.text ?? "(no es texto)"}`);
    }
  } catch (error) {
    console.error("Error:", error instanceof Error ? error.message : error);
    await new Promise((r) => setTimeout(r, 5000));
  }
}
