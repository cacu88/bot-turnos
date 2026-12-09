export const REPO_URL = "https://github.com/cacu88/bot-turnos";

// El bot de demo en Telegram (undefined si no está configurado: los botones no se muestran).
export function telegramUrl(): string | undefined {
  const username = process.env.TELEGRAM_BOT_USERNAME;
  return username ? `https://t.me/${username}` : undefined;
}

// Estilo compartido de las tarjetas con borde.
export const CARD = "rounded-2xl border border-zinc-200 dark:border-zinc-800";
