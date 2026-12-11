import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, beforeEach, describe, test } from "node:test";

process.env.DATABASE_URL = `file:${join(mkdtempSync(join(tmpdir(), "maint-")), "test.db")}`;

const { migrate } = await import("drizzle-orm/libsql/migrator");
const { db } = await import("../src/db/index.ts");
const { appointments, loginFailures, messages, ownerAlerts, pendingBookings, processedUpdates } = await import("../src/db/schema.ts");
const { ALERT_EVERY_MS, alertOwner } = await import("../src/lib/alerts.ts");
const { KEEP, purgeOld } = await import("../src/lib/cleanup.ts");
const { BOT_LIMIT_REPLY, BUSY_REPLY, DAILY_LIMIT_REPLY, LIMITS, MENU, handleIncoming } = await import("../src/lib/bot.ts");
const { AiUnavailable } = await import("../src/lib/ai.ts");
const { parseUpdate } = await import("../src/lib/telegram.ts");

const NOW = Date.UTC(2026, 11, 9, 15);
const OWNER = "telegram:999";
type Button = import("../src/lib/bot.ts").Button;
const sent: { chatId: string; text: string; buttons?: Button[] }[] = [];
const send = async (chatId: string, text: string, buttons?: Button[]) => {
  sent.push({ chatId, text, buttons });
};
const toOwner = () => sent.filter((m) => m.chatId === OWNER);
let update = 1;
const tg = (chat: number, text: string) => parseUpdate({ update_id: update++, message: { chat: { id: chat }, text, from: { first_name: "Ana" } } })!;
let aiCalls = 0;
const okAi = () => async () => {
  aiCalls++;
  return "respuesta";
};
const failingAi = (error: Error) => () => async () => {
  throw error;
};

before(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
});

beforeEach(async () => {
  sent.length = 0;
  aiCalls = 0;
  await db.delete(messages);
  await db.delete(ownerAlerts);
});

describe("avisos al dueño", () => {
  test("avisa una vez por hora de cada tipo", async () => {
    const opts = { now: NOW, ownerChatId: OWNER };
    assert.equal(await alertOwner(send, "x", "algo falló", opts), true);
    assert.equal(await alertOwner(send, "x", "algo falló", { ...opts, now: NOW + 60_000 }), false);
    assert.equal(await alertOwner(send, "otro", "otra cosa", opts), true); // otro tipo sí
    assert.equal(await alertOwner(send, "x", "algo falló", { ...opts, now: NOW + ALERT_EVERY_MS }), true);
    assert.deepEqual(toOwner().map((m) => m.text), ["⚠️ algo falló", "⚠️ otra cosa", "⚠️ algo falló"]);
  });

  test("dos fallas al mismo tiempo: un solo aviso", async () => {
    const results = await Promise.all([1, 2, 3].map(() => alertOwner(send, "y", "a la vez", { now: NOW, ownerChatId: OWNER })));
    assert.equal(results.filter(Boolean).length, 1);
    assert.equal(toOwner().length, 1);
  });

  test("sin OWNER_CHAT_ID no avisa, y si Telegram falla no rompe nada", async () => {
    assert.equal(await alertOwner(send, "z", "texto", { now: NOW, ownerChatId: "" }), false);
    const broken = async () => {
      throw new Error("Telegram caído");
    };
    assert.equal(await alertOwner(broken, "z", "texto", { now: NOW, ownerChatId: OWNER }), false);
    // Como no llegó, el siguiente problema vuelve a intentar (no espera una hora).
    assert.equal(await alertOwner(send, "z", "texto", { now: NOW + 60_000, ownerChatId: OWNER }), true);
  });

  test("error inesperado de la IA: el cliente ve 'probá en un minuto' y el dueño recibe un aviso", async () => {
    await handleIncoming(tg(1, "hola"), send, { ai: failingAi(new Error("clave inválida")), now: NOW, ownerChatId: OWNER });
    assert.equal(sent.find((m) => m.chatId === "telegram:1")?.text, BUSY_REPLY);
    assert.equal(toOwner().length, 1);
    assert.match(toOwner()[0].text, /^⚠️ La IA dio un error inesperado/);
  });

  test("IA saturada (lo normal del plan gratis): no molesta al dueño", async () => {
    await handleIncoming(tg(2, "hola"), send, { ai: failingAi(new AiUnavailable("503")), now: NOW, ownerChatId: OWNER });
    assert.equal(sent.find((m) => m.chatId === "telegram:2")?.text, BUSY_REPLY);
    assert.equal(toOwner().length, 0);
  });
});

describe("tope de IA entre todos los clientes", () => {
  // Llena las últimas 24 horas con mensajes de muchos chats distintos (ninguno pasa su propio límite).
  async function fill(count: number, at = NOW - 3_600_000) {
    const rows = Array.from({ length: count }, (_, i) => ({ chatId: `telegram:${1000 + (i % 100)}`, role: "user" as const, text: "hola", createdAt: at }));
    for (let i = 0; i < rows.length; i += 100) await db.insert(messages).values(rows.slice(i, i + 100));
  }

  test("debajo del tope contesta la IA", async () => {
    await fill(LIMITS.allChatsPerDay - 1);
    await handleIncoming(tg(3, "hola"), send, { ai: okAi, now: NOW, ownerChatId: OWNER });
    assert.equal(aiCalls, 1);
  });

  test("al llegar al tope: mensaje fijo sin IA, no se guarda y el dueño recibe un solo aviso", async () => {
    await fill(LIMITS.allChatsPerDay);
    await handleIncoming(tg(4, "hola"), send, { ai: okAi, now: NOW, ownerChatId: OWNER });
    await handleIncoming(tg(5, "hola"), send, { ai: okAi, now: NOW + 1000, ownerChatId: OWNER });
    assert.equal(aiCalls, 0);
    assert.deepEqual(sent.filter((m) => m.chatId !== OWNER).map((m) => m.text), [BOT_LIMIT_REPLY, BOT_LIMIT_REPLY]);
    assert.equal(toOwner().length, 1);
    assert.match(toOwner()[0].text, new RegExp(`tope de ${LIMITS.allChatsPerDay} mensajes`));
    assert.equal((await db.select().from(messages)).length, LIMITS.allChatsPerDay);
  });

  test("con el tope lleno, /start y los botones siguen andando (no usan IA)", async () => {
    await fill(LIMITS.allChatsPerDay);
    await handleIncoming(tg(7, "/start"), send, { ai: okAi, now: NOW, ownerChatId: OWNER });
    assert.deepEqual(sent.at(-1)?.buttons, MENU);
    const info = parseUpdate({ update_id: update++, callback_query: { id: "q1", data: "menu:info", from: { first_name: "Ana" }, message: { chat: { id: 7 }, message_id: 1 } } })!;
    await handleIncoming(info, send, { ai: okAi, now: NOW, ownerChatId: OWNER });
    assert.match(sent.at(-1)!.text, /Corte de pelo/);
    assert.equal(aiCalls, 0);
  });

  test("si el cliente ya pasó SU límite del día, ve ese aviso (no el del bot)", async () => {
    await fill(LIMITS.allChatsPerDay);
    const rows = Array.from({ length: LIMITS.perDay }, () => ({ chatId: "telegram:8", role: "user" as const, text: "hola", createdAt: NOW - 3_600_000 }));
    await db.insert(messages).values(rows);
    await handleIncoming(tg(8, "hola"), send, { ai: okAi, now: NOW, ownerChatId: OWNER });
    assert.equal(sent.at(-1)?.text, DAILY_LIMIT_REPLY);
  });

  test("los mensajes de hace más de 24 horas no cuentan", async () => {
    await fill(LIMITS.allChatsPerDay, NOW - 25 * 3_600_000);
    await handleIncoming(tg(6, "hola"), send, { ai: okAi, now: NOW, ownerChatId: OWNER });
    assert.equal(aiCalls, 1);
  });
});

describe("cupo gratis de WhatsApp", () => {
  test("avisa una sola vez por mes al pasar los 800 mensajes", async () => {
    const { WHATSAPP_WARN_AT, checkWhatsAppQuota, whatsappSentThisMonth } = await import("../src/lib/whatsapp-quota.ts");
    const monthStart = Date.UTC(2026, 11, 1);
    const rows = (n: number, at: number, chat = "whatsapp:59899111222") => Array.from({ length: n }, () => ({ chatId: chat, role: "bot" as const, text: "r", createdAt: at }));
    await db.insert(messages).values(rows(50, monthStart - 1000)); // mes pasado: no cuenta
    await db.insert(messages).values(rows(50, NOW, "telegram:1")); // Telegram: no cuenta
    for (let i = 0; i < WHATSAPP_WARN_AT - 1; i += 100) await db.insert(messages).values(rows(Math.min(100, WHATSAPP_WARN_AT - 1 - i), NOW));
    assert.equal(await whatsappSentThisMonth(NOW), WHATSAPP_WARN_AT - 1);

    const opts = { ownerChatId: OWNER };
    process.env.OWNER_CHAT_ID = opts.ownerChatId;
    await checkWhatsAppQuota(send, NOW);
    assert.equal(toOwner().length, 0); // todavía no

    await db.insert(messages).values(rows(1, NOW));
    await checkWhatsAppQuota(send, NOW);
    await checkWhatsAppQuota(send, NOW + 2 * ALERT_EVERY_MS); // horas después: no repite
    assert.equal(toOwner().length, 1);
    assert.match(toOwner()[0].text, /WhatsApp: el bot ya mandó unos 800 de los 1000/);
    delete process.env.OWNER_CHAT_ID;
  });
});

describe("limpieza diaria", () => {
  test("borra lo viejo de cada tabla y deja lo reciente", async () => {
    await Promise.all([db.delete(processedUpdates), db.delete(pendingBookings), db.delete(loginFailures)]);
    const old = (keep: number) => NOW - keep - 1000;
    const recent = NOW - 1000;
    await db.insert(messages).values([
      { chatId: "telegram:7", role: "user", text: "viejo", createdAt: old(KEEP.messages) },
      { chatId: "telegram:7", role: "user", text: "nuevo", createdAt: recent },
    ]);
    await db.insert(processedUpdates).values([
      { id: "telegram:old", receivedAt: old(KEEP.processedUpdates) },
      { id: "telegram:new", receivedAt: recent },
    ]);
    const proposal = { chatId: "telegram:7", date: "2026-12-10", time: "10:00", service: "Corte de pelo", customerName: "Ana" };
    await db.insert(pendingBookings).values([
      { ...proposal, createdAt: old(KEEP.pendingBookings) },
      { ...proposal, createdAt: recent },
    ]);
    await db.insert(loginFailures).values([
      { at: old(KEEP.loginFailures), ipHash: "a" },
      { at: recent, ipHash: "a" },
    ]);

    // Un turno de hace 2 meses: es historial del negocio, no se borra.
    const longAgo = NOW - 60 * 86_400_000;
    await db.insert(appointments).values({ chatId: "telegram:7", customerName: "Ana", service: "Corte de pelo", startsAt: longAgo, endsAt: longAgo + 1_800_000, createdAt: longAgo - 86_400_000 });

    assert.deepEqual(await purgeOld(NOW), { messages: 1, processedUpdates: 1, pendingBookings: 1, loginFailures: 1 });
    assert.equal((await db.select().from(appointments)).length, 1);
    assert.deepEqual((await db.select().from(messages)).map((m) => m.text), ["nuevo"]);
    assert.deepEqual((await db.select().from(processedUpdates)).map((u) => u.id), ["telegram:new"]);
    assert.equal((await db.select().from(pendingBookings)).length, 1);
    assert.equal((await db.select().from(loginFailures)).length, 1);
    assert.deepEqual(await purgeOld(NOW), { messages: 0, processedUpdates: 0, pendingBookings: 0, loginFailures: 0 }); // nada más para borrar
  });
});
