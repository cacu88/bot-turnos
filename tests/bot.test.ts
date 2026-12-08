import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, describe, test } from "node:test";

// Base propia para la prueba (un archivo temporal), así no toca local.db.
process.env.DATABASE_URL = `file:${join(mkdtempSync(join(tmpdir(), "bot-")), "test.db")}`;

const { migrate } = await import("drizzle-orm/libsql/migrator");
const { db } = await import("../src/db/index.ts");
const { messages } = await import("../src/db/schema.ts");
const { BUSY_REPLY, DAILY_LIMIT_REPLY, LIMITS, MENU, TOO_FAST_REPLY, handleIncoming, infoText } = await import("../src/lib/bot.ts");
const { AiUnavailable } = await import("../src/lib/ai.ts");
const { isFromTelegram, parseUpdate } = await import("../src/lib/telegram.ts");
type Turn = import("../src/lib/ai.ts").Turn;
type Button = import("../src/lib/bot.ts").Button;

// "Telegram de mentira": guarda lo que el bot mandaría.
const sent: { chatId: string; text: string; buttons?: Button[] }[] = [];
const send = async (chatId: string, text: string, buttons?: Button[]) => {
  sent.push({ chatId, text, buttons });
};

// "IA de mentira": anota lo que recibió y responde algo fijo.
const seen: Turn[][] = [];
const fakeAi = () => async (_system: string, history: Turn[]) => {
  seen.push(history);
  return `respuesta ${seen.length}`;
};
const deps = { ai: fakeAi };
const tg = (id: number, chat: number, text?: string) =>
  parseUpdate({ update_id: id, message: { chat: { id: chat }, ...(text === undefined ? {} : { text }), from: { first_name: "Ana" } } })!;

before(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
});

describe("mensajes de Telegram", () => {
  test("traduce un mensaje de texto", () => {
    assert.deepEqual(tg(7, 42, "hola"), { id: "telegram:7", chatId: "telegram:42", text: "hola", name: "Ana" });
  });

  test("ignora lo que no es un mensaje (ediciones, botones, basura)", () => {
    assert.equal(parseUpdate({ update_id: 8, edited_message: {} }), null);
    assert.equal(parseUpdate("cualquier cosa"), null);
    assert.equal(parseUpdate(null), null);
  });
});

describe("el bot", () => {
  test("contesta una sola vez aunque Telegram reenvíe el mensaje", async () => {
    sent.length = 0;
    const msg = tg(100, 1, "quiero un turno");
    assert.equal(await handleIncoming(msg, send, deps), "replied");
    assert.equal(await handleIncoming(msg, send, deps), "duplicate");
    assert.equal(sent.length, 1);
    assert.equal(sent[0].chatId, "telegram:1");
  });

  test("dos copias al mismo tiempo: también una sola respuesta", async () => {
    sent.length = 0;
    const msg = tg(101, 1, "hola");
    const results = await Promise.all([handleIncoming(msg, send, deps), handleIncoming(msg, send, deps)]);
    assert.deepEqual(results.sort(), ["duplicate", "replied"]);
    assert.equal(sent.length, 1);
  });

  test("foto o audio: avisa que solo entiende texto", async () => {
    sent.length = 0;
    await handleIncoming(tg(102, 2), send, deps);
    assert.match(sent[0].text, /solo entiendo mensajes de texto/);
  });

  test("/start: saludo fijo, sin usar la IA", async () => {
    sent.length = 0;
    const before = seen.length;
    await handleIncoming(tg(103, 3, "/start"), send, deps);
    assert.match(sent[0].text, /Hola Ana/);
    assert.equal(seen.length, before);
  });

  test("la IA recibe la conversación, empezando por el cliente", async () => {
    await handleIncoming(tg(104, 3, "¿cuánto sale el corte?"), send, deps);
    await handleIncoming(tg(105, 3, "¿y con barba?"), send, deps);
    // El saludo de /start quedó afuera: la charla empieza con el cliente.
    assert.deepEqual(seen.at(-1), [
      { role: "user", text: "¿cuánto sale el corte?" },
      { role: "bot", text: `respuesta ${seen.length - 1}` },
      { role: "user", text: "¿y con barba?" },
    ]);
  });

  test("la IA ve como mucho los últimos 10 mensajes", async () => {
    for (let i = 0; i < 8; i++) await handleIncoming(tg(200 + i, 4, `mensaje ${i}`), send, deps);
    const last = seen.at(-1)!;
    // Últimos 10 (bot, user, ..., user) menos el primero del bot: 9.
    assert.equal(last.length, 9);
    assert.deepEqual(last.at(-1), { role: "user", text: "mensaje 7" });
    assert.equal(last[0].role, "user");
  });

  test("IA saturada: pide que escriban en un minuto y no lo guarda en la charla", async () => {
    sent.length = 0;
    const busy = () => async () => {
      throw new AiUnavailable("503");
    };
    await handleIncoming(tg(300, 5, "hola"), send, { ai: busy });
    assert.equal(sent[0].text, BUSY_REPLY);
    const rows = await db.select().from(messages);
    assert.deepEqual(rows.filter((r) => r.chatId === "telegram:5").map((r) => r.role), ["user"]);
  });
});

describe("turnos", () => {
  const NOW = Date.parse("2026-12-10T09:00:00-03:00");
  // IA de mentira que prepara la reserva con la herramienta (y opcionalmente falla después).
  const bookingAi = (failAfter: boolean, hora = "11:00") => () => async (_s: string, _h: Turn[], tools?: import("../src/lib/ai.ts").Tool[]) => {
    const r = await tools!.find((t) => t.name === "preparar_reserva")!.run({ fecha: "2026-12-12", hora, servicio: "Corte de pelo", nombre: "Ana" });
    if (failAfter) throw new AiUnavailable("503 después de preparar");
    return r.ok ? "¡Ya te reservé!" : "No se pudo"; // la IA miente: el bot no debe mostrar esto
  };
  const tap = (updateId: number, chat: number, data: string) =>
    parseUpdate({ update_id: updateId, callback_query: { id: "cb", data, from: { first_name: "Ana" }, message: { chat: { id: chat }, message_id: 1 } } })!;
  const appointmentsOf = async (chatId: string) => {
    const { appointments } = await import("../src/db/schema.ts");
    return (await db.select().from(appointments)).filter((a) => a.chatId === chatId && a.cancelledAt === null);
  };

  test("la IA no reserva: el cliente ve un resumen del código con botones, sin aviso al dueño", async () => {
    sent.length = 0;
    await handleIncoming(tg(400, 6, "corte el sábado 11:00, Ana"), send, { ai: bookingAi(false), now: NOW, ownerChatId: "telegram:999" });
    assert.equal(sent.length, 1);
    assert.match(sent[0].text, /Te reservo esto:\n✂️ Corte de pelo\n📅 sábado, 12 de diciembre a las 11:00\n👤 Ana/);
    assert.doesNotMatch(sent[0].text, /Ya te reservé/);
    assert.deepEqual(sent[0].buttons?.map((b) => b.text), ["✅ Reservar", "✏️ Cambiar"]);
    assert.equal((await appointmentsOf("telegram:6")).length, 0);
  });

  test("al tocar ✅ Reservar: reserva, confirma y le avisa al dueño", async () => {
    const action = sent[0].buttons![0].action;
    sent.length = 0;
    await handleIncoming(tap(410, 6, action), send, { now: NOW + 60_000, ownerChatId: "telegram:999" });
    assert.match(sent[0].text, /¡Listo! Tu turno quedó reservado: Corte de pelo el sábado, 12 de diciembre a las 11:00/);
    assert.equal(sent[1].chatId, "telegram:999");
    assert.match(sent[1].text, /Nuevo turno: Ana · Corte de pelo · sábado, 12 de diciembre a las 11:00/);
    assert.equal((await appointmentsOf("telegram:6")).length, 1);
    // Tocarlo de nuevo (otro update) no reserva dos veces.
    sent.length = 0;
    await handleIncoming(tap(411, 6, action), send, { now: NOW + 120_000, ownerChatId: "telegram:999" });
    assert.match(sent[0].text, /ya no vale/);
    assert.equal(sent.length, 1);
  });

  test("si la IA falla después de preparar, el cliente igual ve el resumen con botones", async () => {
    sent.length = 0;
    await handleIncoming(tg(401, 7, "reservame"), send, { ai: bookingAi(true, "15:00"), now: NOW, ownerChatId: "telegram:999" });
    assert.match(sent[0].text, /Te reservo esto/);
    assert.equal(sent[0].buttons?.length, 2);
  });

  test("/id: muestra el identificador del chat (para OWNER_CHAT_ID)", async () => {
    sent.length = 0;
    await handleIncoming(tg(402, 8, "/id"), send, deps);
    assert.equal(sent[0].text, "Tu identificador de chat es: telegram:8");
  });
});

describe("atajos del saludo y 'escribiendo…'", () => {
  const press = (updateId: number, chat: number, data: string) =>
    parseUpdate({ update_id: updateId, callback_query: { id: "cb", data, from: { first_name: "Ana" }, message: { chat: { id: chat }, message_id: 1 } } })!;

  test("/start saluda con los 3 atajos, sin IA", async () => {
    sent.length = 0;
    let aiCalls = 0;
    await handleIncoming(tg(800, 80, "/start"), send, { ai: () => async () => (aiCalls++, "x") });
    assert.deepEqual(sent[0].buttons, MENU);
    assert.equal(aiCalls, 0);
  });

  test("💈 Precios y horarios: datos fijos del negocio, sin IA", async () => {
    sent.length = 0;
    let aiCalls = 0;
    await handleIncoming(press(801, 80, "menu:info"), send, { ai: () => async () => (aiCalls++, "x") });
    assert.equal(sent[0].text, infoText());
    assert.match(sent[0].text, /Corte de pelo: \$U 450/);
    assert.equal(aiCalls, 0);
  });

  test("🔎 Mi turno sin turnos: lo dice y ofrece buscar uno", async () => {
    sent.length = 0;
    await handleIncoming(press(802, 80, "menu:mine"), send, deps);
    assert.match(sent[0].text, /No tenés turnos reservados/);
  });

  test("📅 Sacar turno: sigue como si lo hubiera escrito (lo atiende la IA)", async () => {
    sent.length = 0;
    const seenHere: Turn[][] = [];
    await handleIncoming(press(803, 81, "menu:turno"), send, { ai: () => async (_s: string, h: Turn[]) => (seenHere.push(h), "¿Qué servicio?") });
    assert.equal(seenHere[0].at(-1)?.text, "Quiero sacar un turno");
    assert.equal(sent[0].text, "¿Qué servicio?");
  });

  test("muestra 'escribiendo…' antes de llamar a la IA (y si falla, contesta igual)", async () => {
    sent.length = 0;
    const order: string[] = [];
    const typing = async () => {
      order.push("typing");
      throw new Error("Telegram caído");
    };
    await handleIncoming(tg(804, 82, "hola"), send, { ai: () => async () => (order.push("ai"), "hola!"), typing });
    assert.deepEqual(order, ["typing", "ai"]);
    assert.equal(sent[0].text, "hola!");
  });

  test("/start, /id y botones no muestran 'escribiendo…' (no hay IA)", async () => {
    let typed = 0;
    const typing = async () => void typed++;
    await handleIncoming(tg(805, 83, "/start"), send, { ...deps, typing });
    await handleIncoming(press(806, 83, "menu:info"), send, { ...deps, typing });
    assert.equal(typed, 0);
  });
});

describe("límite de mensajes por chat", () => {
  const NOW = Date.parse("2026-12-10T12:00:00-03:00");
  // Carga mensajes del cliente directo en la base, `ago` milisegundos antes de NOW.
  const history = async (chatId: string, count: number, ago: number) => {
    for (let i = 0; i < count; i++) await db.insert(messages).values({ chatId, role: "user", text: `m${i}`, createdAt: NOW - ago - i });
  };
  let aiCalls = 0;
  const countingAi = () => async () => (aiCalls++, "ok");
  const userRows = async (chatId: string) => (await db.select().from(messages)).filter((m) => m.chatId === chatId && m.role === "user").length;

  test("más de 10 en un minuto: pide esperar, sin IA y sin guardar", async () => {
    await history("telegram:70", LIMITS.perMinute, 1_000);
    sent.length = 0;
    aiCalls = 0;
    await handleIncoming(tg(700, 70, "hola?"), send, { ai: countingAi, now: NOW });
    assert.equal(sent[0].text, TOO_FAST_REPLY);
    assert.equal(aiCalls, 0);
    assert.equal(await userRows("telegram:70"), LIMITS.perMinute);
  });

  test("pasado el minuto, vuelve a contestar", async () => {
    sent.length = 0;
    aiCalls = 0;
    await handleIncoming(tg(701, 70, "ahora sí"), send, { ai: countingAi, now: NOW + 61_000 });
    assert.equal(sent[0].text, "ok");
    assert.equal(aiCalls, 1);
  });

  test("100 en el día: avisa que por hoy no, aunque vaya lento", async () => {
    await history("telegram:71", LIMITS.perDay, 3_600_000);
    sent.length = 0;
    aiCalls = 0;
    await handleIncoming(tg(702, 71, "otra"), send, { ai: countingAi, now: NOW });
    assert.equal(sent[0].text, DAILY_LIMIT_REPLY);
    assert.equal(aiCalls, 0);
  });

  test("los de ayer no cuentan, y otro chat no se ve afectado", async () => {
    await history("telegram:72", LIMITS.perDay, 25 * 3_600_000);
    sent.length = 0;
    await handleIncoming(tg(703, 72, "hola"), send, { ai: countingAi, now: NOW });
    await handleIncoming(tg(704, 73, "hola"), send, { ai: countingAi, now: NOW });
    assert.deepEqual(sent.map((m) => m.text), ["ok", "ok"]);
  });

  test("/start sigue andando aunque esté en el límite (no gasta IA)", async () => {
    sent.length = 0;
    await handleIncoming(tg(705, 71, "/start"), send, { ai: countingAi, now: NOW });
    assert.match(sent[0].text, /Soy el asistente/);
  });
});

describe("webhook", () => {
  test("solo acepta pedidos con el secreto correcto", () => {
    const h = (value?: string) => new Headers(value ? { "x-telegram-bot-api-secret-token": value } : {});
    assert.equal(isFromTelegram(h("s3creto"), "s3creto"), true);
    assert.equal(isFromTelegram(h("otro"), "s3creto"), false);
    assert.equal(isFromTelegram(h(), "s3creto"), false);
    // Sin secreto configurado no se acepta nada (ni siquiera un pedido sin secreto).
    assert.equal(isFromTelegram(h(), undefined), false);
    assert.equal(isFromTelegram(h(""), ""), false);
  });
});
