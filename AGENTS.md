# Bot de turnos (portfolio)

Bot de Telegram para un negocio chico (turnos). Pieza de portfolio freelance. Ver README.md.

- Explicá en español y simple. Código y mensajes de commit en inglés.
- Sin librerías innecesarias: Telegram y la IA van con `fetch`. Pedí aprobación antes de instalar paquetes.
- El núcleo (`src/lib/bot.ts`) no depende del canal ni del proveedor de IA: Telegram/WhatsApp y Gemini/Claude son adaptadores.
- Todo gratis: Vercel + Turso gratis, IA con Gemini nivel gratis (se satura con 503: responder "probá en un minuto", no reintentar en bucle). En el nivel gratis Google puede usar los datos: solo datos de demo.
- Cada mensaje se procesa una sola vez (`processed_updates`). El webhook responde enseguida y procesa con `after()`.
- Producción y secretos: no leas los `.env*` (salvo `.env.example`) ni corras `npm run prod:*`; esos comandos los corre el dueño.
- Pruebas: `npm test` (node:test, base temporal) y `npm run test:e2e` (Playwright 1.65.1, misma versión que la penca para reusar el Chromium; base propia en e2e/.tmp, Telegram apagado, celular Pixel 7). Bot local: `npm run bot:local`.

## Etapas
1. ✅ Esqueleto: el bot repite lo que le escriben.
2. ✅ IA (Gemini) con memoria de la conversación.
3. ✅ Turnos: horarios libres y reservas (herramientas de la IA), aviso al dueño por mensaje.
4. ✅ Publicación en Vercel + Turso con webhook (https://bot-turnos-pearl.vercel.app).
5. ✅ Recordatorios del día anterior con botones Confirmo/Cancelar (Vercel Cron 21:00 UTC → /api/reminders, protegido con CRON_SECRET). Probar en local: `npm run reminders:local -- --now`.
6. ✅ Confirmación obligatoria: la IA solo usa `preparar_reserva` (propuesta en `pending_bookings`); el turno se guarda al tocar "✅ Reservar" (`src/lib/proposals.ts`).
7. ✅ Límite por chat (10/min, 30/día) y global (200 mensajes a la IA en 24 h entre todos; cada mensaje usa 1–6 llamadas y Gemini gratis da 500/día), `LIMITS` en bot.ts: pasado eso responde fijo sin llamar a la IA y no guarda el mensaje.
   Avisos al dueño por fallas (`alerts.ts`, tabla `owner_alerts`: uno por hora por tipo; el 503 de Gemini no avisa). El cron diario también borra datos viejos (`cleanup.ts`: charlas 30 días; los turnos no se borran).
8. ✅ Panel del dueño en `/panel` (PANEL_PASSWORD, cookie firmada en `panel-auth.ts`; lógica en `agenda.ts`): agenda del día y 7 días, cancelar con aviso al cliente, bloquear días (`blocked_days`, respetado por `freeSlots`). Cada server action llama a `requireOwner()`. Con cacheComponents: lo que lee cookies va dentro de `<Suspense>` y después de `connection()`.
9. ✅ Landing de producto (`src/app/page.tsx`, una sección por archivo en `src/app/_landing/`) y panel de ejemplo público `/panel/demo` (datos inventados de `src/lib/demo.ts`, sin login, los botones solo avisan). La vista del panel es compartida (`agenda-view.tsx`, partes en `src/app/panel/_components/`).
   Componentes chicos (filosofía midudev): piezas repetidas en `src/components/ui/` (`buttonClass`/`ButtonLink`, `StatusBadge`, `StatCard`). Las carpetas con "_" son privadas (Next no las hace páginas).
10. ✅ WhatsApp (API oficial de Meta, etapa 1 gratis: número de prueba, 5 destinatarios). Adaptador `whatsapp.ts` (firma X-Hub-Signature-256 con WHATSAPP_APP_SECRET, botones: máx. 3 y títulos ≤ 20), webhook `/api/whatsapp`, `channels.ts` elige el canal por el prefijo del chat.
    Regla de Meta: gratis solo dentro de las 24 h desde el último mensaje del cliente (1.000 por mes por número; sin tarjeta no cobra). Las plantillas son pagas: el bot NO le escribe primero a WhatsApp (sin recordatorios; `canStartChat`). Aviso al dueño al llegar a 800 en el mes (`whatsapp-quota.ts`). El dueño sigue recibiendo todo por Telegram.
    Configuración en Meta (lo que costó): app publicada (pide `/privacidad`), webhook con el campo `messages`, y la app suscrita a la cuenta de WhatsApp (`POST /{WABA_ID}/subscribed_apps` desde el Explorador de la API Graph): sin eso el "Probar" anda pero los mensajes reales no llegan. Token permanente: usuario del sistema "bot-turnos" del portfolio, con la app Y la cuenta de WhatsApp asignadas (sin la cuenta: error #10 "Viewer cannot access"). En WhatsApp no hay "Iniciar": el primer mensaje del chat lleva el menú, y escribir "menú" lo muestra de nuevo (`isMenuRequest`).

Bot de prueba: `.env.local` usa @turnos_dev_facu_bot + local.db (no toca producción). Producción: token en Vercel y `.env.production.local`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
