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
const { handleIncoming } = await import("../src/lib/bot.ts");
const { isFromTelegram, parseUpdate } = await import("../src/lib/telegram.ts");

// "Telegram de mentira": guarda lo que el bot mandaría.
const sent: { chatId: string; text: string }[] = [];
const send = async (chatId: string, text: string) => {
  sent.push({ chatId, text });
};

before(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
});

describe("mensajes de Telegram", () => {
  test("traduce un mensaje de texto", () => {
    const msg = parseUpdate({ update_id: 7, message: { chat: { id: 42 }, text: "hola", from: { first_name: "Ana" } } });
    assert.deepEqual(msg, { id: "telegram:7", chatId: "telegram:42", text: "hola", name: "Ana" });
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
    const msg = parseUpdate({ update_id: 100, message: { chat: { id: 1 }, text: "quiero un turno" } })!;
    assert.equal(await handleIncoming(msg, send), "replied");
    assert.equal(await handleIncoming(msg, send), "duplicate");
    assert.equal(sent.length, 1);
    assert.equal(sent[0].chatId, "telegram:1");
  });

  test("dos copias al mismo tiempo: también una sola respuesta", async () => {
    sent.length = 0;
    const msg = parseUpdate({ update_id: 101, message: { chat: { id: 1 }, text: "hola" } })!;
    const results = await Promise.all([handleIncoming(msg, send), handleIncoming(msg, send)]);
    assert.deepEqual(results.sort(), ["duplicate", "replied"]);
    assert.equal(sent.length, 1);
  });

  test("foto o audio: avisa que solo entiende texto", async () => {
    sent.length = 0;
    const msg = parseUpdate({ update_id: 102, message: { chat: { id: 2 } } })!;
    await handleIncoming(msg, send);
    assert.match(sent[0].text, /solo entiendo mensajes de texto/);
  });

  test("guarda la conversación (para que la IA la recuerde)", async () => {
    const rows = await db.select().from(messages);
    const chat1 = rows.filter((r) => r.chatId === "telegram:1").map((r) => r.role);
    assert.deepEqual(chat1, ["user", "bot", "user", "bot"]);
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
