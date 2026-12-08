// Manda ahora los recordatorios de mañana, sin esperar al cron.
// Uso: npm run reminders:local   (con el bot de prueba y local.db)
import { sendReminders } from "../src/lib/reminders.ts";
import { sendMessage } from "../src/lib/telegram.ts";

// --now: ignora que el turno se haya reservado hace poco (para probar enseguida).
const now = Date.now();
const result = await sendReminders(sendMessage, now, { includeRecent: process.argv.includes("--now") });
console.log(`📨 Enviados: ${result.sent} · Fallaron: ${result.failed}`);
