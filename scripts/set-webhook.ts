// Conecta el bot de Telegram con la app publicada en Vercel.
// Uso: npm run prod:webhook -- https://tu-app.vercel.app
// Lee TELEGRAM_BOT_TOKEN y TELEGRAM_WEBHOOK_SECRET de .env.production.local
// (tienen que ser los mismos que cargaste en Vercel).
import { getWebhookInfo, setWebhook } from "../src/lib/telegram.ts";

const base = process.argv[2]?.replace(/\/+$/, "");
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
if (!base || !/^https:\/\//.test(base)) {
  console.error("Falta la URL: npm run prod:webhook -- https://tu-app.vercel.app");
  process.exit(1);
}
if (!secret) {
  console.error("Falta TELEGRAM_WEBHOOK_SECRET en .env.production.local");
  process.exit(1);
}

await setWebhook(`${base}/api/telegram`, secret);
const info = await getWebhookInfo();
console.log(`✅ Webhook: ${info.url}`);
console.log(`   Mensajes pendientes: ${info.pending_update_count}`);
if (info.last_error_message) console.log(`   Último error: ${info.last_error_message}`);
