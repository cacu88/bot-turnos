# Bot de turnos

Asistente por Telegram para un negocio chico: responde preguntas, muestra horarios libres y reserva turnos.
Proyecto de portfolio. Stack: Next.js + TypeScript, Turso/SQLite + Drizzle, Zod. Telegram y la IA se usan con `fetch`, sin librerías.

## Probarlo en tu Mac

1. En Telegram, hablale a **@BotFather**, mandá `/newbot` y seguí los pasos. Te da un token.
2. Copiá `.env.example` como `.env.local` y pegá el token en `TELEGRAM_BOT_TOKEN`.
3. `npm run db:migrate` (crea la base local) y `npm run bot:local`.
4. Escribile a tu bot en Telegram.

## Cómo está armado

- `src/lib/bot.ts`: el corazón. No sabe de qué canal viene el mensaje. Cada mensaje se contesta una sola vez aunque llegue repetido.
- `src/lib/telegram.ts`: adaptador de Telegram (traduce mensajes y manda respuestas). WhatsApp sería otro adaptador igual.
- `src/app/api/telegram/route.ts`: webhook para producción. Contesta "recibido" enseguida y procesa después.
- `scripts/poll.ts`: el bot en tu Mac, sin publicar nada.
- Pruebas: `npm test`.
