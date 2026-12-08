# Bot de turnos

Asistente por Telegram para un negocio chico: responde preguntas, muestra horarios libres y reserva turnos.
Proyecto de portfolio. Stack: Next.js + TypeScript, Turso/SQLite + Drizzle, Zod. Telegram y la IA se usan con `fetch`, sin librerías.

## Probarlo en tu Mac

1. En Telegram, hablale a **@BotFather**, mandá `/newbot` y seguí los pasos. Te da un token.
2. Copiá `.env.example` como `.env.local` y pegá el token en `TELEGRAM_BOT_TOKEN`.
3. `npm run db:migrate` (crea la base local) y `npm run bot:local`.
4. Escribile a tu bot en Telegram.
5. Para recibir los avisos de turnos: mandale `/id` al bot y poné lo que responde en `OWNER_CHAT_ID` (en `.env.local`).

## Publicado

- Página: https://bot-turnos-pearl.vercel.app · Bot: https://t.me/turnos_demo_facu_bot
- Vercel (región São Paulo) + Turso. Las claves van en Vercel y en `.env.production.local` (no se sube).
- `npm run prod:migrate`: aplica cambios de la base en Turso (antes de publicar código que los use).
- `npm run prod:webhook -- https://bot-turnos-pearl.vercel.app`: conecta Telegram con Vercel.
- Con el bot publicado, `npm run bot:local` no arranca (lo desconectaría de producción): para probar en la Mac usá otro bot de prueba.

## Cómo está armado

- `src/lib/bot.ts`: el corazón. No sabe de qué canal viene el mensaje. Cada mensaje se contesta una sola vez aunque llegue repetido.
- `src/lib/telegram.ts`: adaptador de Telegram (traduce mensajes y manda respuestas). WhatsApp sería otro adaptador igual.
- `src/app/api/telegram/route.ts`: webhook para producción. Contesta "recibido" enseguida y procesa después.
- `src/lib/schedule.ts`: la agenda (horarios libres, reservar, cancelar). Valida todo: no le cree a la IA.
- `src/lib/tools.ts`: las herramientas que la IA puede usar (consultar horarios, reservar, ver y cancelar turno).
- `src/lib/gemini.ts`: adaptador de Gemini con respaldo a un modelo más liviano si se satura.
- `scripts/poll.ts`: el bot en tu Mac, sin publicar nada.
- Pruebas: `npm test`.
