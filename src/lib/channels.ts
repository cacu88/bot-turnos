import type { Button } from "./bot.ts";
import { sendMessage as sendTelegram } from "./telegram.ts";
import { sendWhatsApp } from "./whatsapp.ts";

// Cada chat sabe de qué canal es por su prefijo ("telegram:123", "whatsapp:59899...").
// Se usa cuando el mensaje no es una respuesta directa: avisos al dueño, cancelaciones
// desde el panel, recordatorios.
export async function sendToChat(chatId: string, text: string, buttons?: Button[]): Promise<void> {
  if (chatId.startsWith("telegram:") || /^-?\d+$/.test(chatId)) return sendTelegram(chatId, text, buttons); // número solo = Telegram (OWNER_CHAT_ID viejo)
  if (chatId.startsWith("whatsapp:")) return sendWhatsApp(chatId, text, buttons);
  throw new Error(`Canal desconocido: ${chatId}`);
}

// Margen de un minuto: mejor no avisar que avisar y que Meta no lo entregue.
export const FREE_REPLY_WINDOW_MS = 24 * 3_600_000 - 60_000;

// ¿El bot puede escribirle primero a este chat, gratis? En WhatsApp no: fuera de las
// 24 horas desde el último mensaje del cliente solo se puede con plantillas pagas.
export function canStartChat(chatId: string): boolean {
  return !chatId.startsWith("whatsapp:");
}
