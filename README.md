# AI Booking Assistant for Small Businesses (WhatsApp & Telegram)

A chat assistant that answers customer questions and books appointments 24/7, in natural language.
Built for a demo barbershop, but the business data lives in a single file, so it can be adapted to any appointment-based business (salons, clinics, studios, tutors).

**Try it live:** [@turnos_demo_facu_bot](https://t.me/turnos_demo_facu_bot) on Telegram · [Landing page](https://bot-turnos-pearl.vercel.app) · [Owner panel demo](https://bot-turnos-pearl.vercel.app/panel/demo) (made-up data, read-only). WhatsApp runs on a Meta test number (it only answers registered phones), so its live demo is on request.
(The demo speaks Spanish, as it targets businesses in Uruguay/Argentina.)

## What it does

- **Answers questions** about services, prices, opening hours, address and payment methods, using only the business's real data (no made-up answers).
- **Shows real availability** and **books appointments** from a conversation like *"can I get a haircut Saturday afternoon?"*.
- **Never books without the customer's OK**: before saving, it shows a summary with a **Book / Change** button. The AI can't book on its own.
- **Lets customers check or cancel** their own appointment.
- **Sends day-before reminders** with one-tap **Confirm / Cancel** buttons, so no-shows drop and freed slots can be rebooked. Appointments already confirmed (e.g. by phone) get a "see you tomorrow" with a single *Can't make it* button instead.
- **Notifies the owner** on Telegram every time an appointment is booked, confirmed or cancelled.
- **Remembers the conversation**, so customers don't have to repeat themselves. Conversations older than 30 days are deleted automatically.
- **Protects the free AI quota**: per-customer limits (10/min, 30/day) plus a bot-wide cap of 200 AI messages per 24 hours (each message can take several AI calls, and the free tier allows 500 a day), with a fixed reply beyond that.
- **Alerts the owner** on Telegram when something breaks (unexpected AI errors, failed reminders, bot-wide cap reached), at most once per hour per problem.
- **Works on Telegram and WhatsApp** (official Meta Cloud API). The core doesn't know which channel a message came from; each customer gets answered on their own channel. WhatsApp only allows free messages within 24 hours of the customer's last message, so day-before reminders stay on Telegram and WhatsApp customers are told to write if they can't make it.
- **Owner web panel** (`/panel`, password-protected): today's agenda and the next 7 days, who confirmed and estimated revenue, confirm by hand (phone confirmations), cancel an appointment (the customer is notified on their chat) and block days off (holidays, vacations) so the bot stops offering them.

## How it's built

- **Next.js + TypeScript** on **Vercel**, with **Turso (SQLite) + Drizzle** as the database and **Zod** for validation.
- **Gemini** through function calling: the AI decides *when* to check availability or propose a booking, but the code decides *whether* it's valid. Every booking is checked against opening hours, notice time and double-booking, and is only saved when the customer taps the confirm button on a summary written by the code, not by the AI. The AI is never trusted blindly.
- **Channel-agnostic core** (`src/lib/bot.ts`): Telegram and WhatsApp are adapters (`channels.ts` picks one per chat), and the same goes for swapping Gemini for another AI provider.
- **Reliable webhook**: it acknowledges Telegram/Meta right away and processes the message afterwards. Every message is handled exactly once, even if the platform retries.
- **Abuse protection**: each chat can send up to 10 messages per minute and 100 per day. Past that, the bot replies with a fixed message and the AI is not called, so one user can't burn the AI quota for everyone.
- **Graceful degradation**: a light model with reasoning turned down answers first (fast, and it has the biggest free quota); if it's overloaded, a stronger model takes over, and if that fails too, it asks the customer to try again in a minute.
- No SDKs: Telegram, WhatsApp and Gemini are called with plain `fetch`. Automated tests use `node:test`.

| File | Role |
| --- | --- |
| `src/lib/business.ts` | Business data and assistant instructions (the only file to change per client) |
| `src/lib/bot.ts` | Core conversation logic |
| `src/lib/schedule.ts` | Availability, booking and cancellation rules |
| `src/lib/tools.ts` | Actions the AI can take |
| `src/lib/proposals.ts` | Booking summary with confirm button (the only way a booking is saved) |
| `src/lib/reminders.ts` | Day-before reminders and their buttons |
| `src/lib/agenda.ts` | Owner actions: agenda, cancel with customer notice, blocked days |
| `src/lib/panel-auth.ts` | Panel login: signed, expiring session cookie (no auth library) |
| `src/app/panel/` | Owner panel pages and server actions; `agenda-view.tsx` (built from small parts in `_components/`) is shared with the demo |
| `src/app/_landing/` | Landing page sections, one small component per file |
| `src/components/ui/` | Reusable UI pieces: button styles, status badge, stat card |
| `src/lib/demo.ts` | Made-up, deterministic data for the public panel demo (`/panel/demo`, never touches the database) |
| `src/lib/gemini.ts` | Gemini adapter with model fallback |
| `src/lib/telegram.ts` | Telegram adapter |
| `src/app/api/telegram/route.ts` | Production webhook |
| `src/app/api/reminders/route.ts` | Daily job (Vercel Cron, 18:00 Uruguay time): reminders, then cleanup of old data |
| `src/lib/whatsapp.ts` / `src/app/api/whatsapp/route.ts` | WhatsApp adapter (Meta Cloud API: signed webhook, text and reply buttons) and its webhook |
| `src/lib/channels.ts` | Routes each message to Telegram or WhatsApp by chat id; WhatsApp can't start conversations for free |
| `src/lib/alerts.ts` / `src/lib/cleanup.ts` | Throttled owner alerts / retention rules for old data |
| `scripts/poll.ts` | Run the bot locally without deploying |

## Run it locally

1. Create a bot with [@BotFather](https://t.me/BotFather) on Telegram (`/newbot`) and get a free [Gemini API key](https://aistudio.google.com/apikey).
2. Copy `.env.example` to `.env.local` and fill in `TELEGRAM_BOT_TOKEN` and `GEMINI_API_KEY`.
3. `npm install`, then `npm run db:migrate` (creates a local SQLite file).
4. `npm run bot:local` and message your bot.
5. To get the owner notifications, send `/id` to the bot and put the answer in `OWNER_CHAT_ID`.

To try the reminders right away: book an appointment for tomorrow, then run `npm run reminders:local -- --now`.

Tests: `npm test` (logic, with a throwaway database) and `npm run test:e2e` (owner panel in a mobile browser with Playwright: login, confirm and cancel appointments, block days, logout, landing and demo panel; own database, Telegram off).

## Deploy

- Set the same variables in Vercel, plus `TELEGRAM_WEBHOOK_SECRET`, `CRON_SECRET` (protects the reminder job), `PANEL_PASSWORD` (owner panel, 12+ characters) and the Turso credentials (`DATABASE_URL`, `DATABASE_AUTH_TOKEN`). Keep a local copy in `.env.production.local`, which is never committed.
- `npm run prod:migrate` applies database changes to Turso (run it before deploying code that needs them).
- `npm run prod:webhook -- https://your-app.vercel.app` connects Telegram to the deployment. Re-run it whenever the bot starts listening to new kinds of updates (e.g. button taps), since Telegram keeps the previous list.
- While the webhook is set, `npm run bot:local` refuses to start for that bot. Use a second bot for local testing.

## Roadmap

- Day-before reminders on WhatsApp too, using Meta-approved message templates (outside the 24-hour window they're billed by Meta, so it's an opt-in for businesses willing to pay).
- Reschedule instead of cancel-and-rebook: a signed, single-use link from the reminder that still goes through the same confirm step.
- Several staff members with their own schedules, so the bot offers slots per professional.
- No-show history in the owner panel, to spot repeat offenders and fill freed slots faster.

## License

© 2026 Facundo Sevrini. All rights reserved. The code is public as a portfolio piece: you can read it and run it locally to evaluate it, but you may not copy, reuse or sell it without written permission. See [LICENSE](LICENSE). Want it for your business? Get in touch.

---

Built by Facundo Sevrini. Available for custom chatbots and automations for small businesses.
