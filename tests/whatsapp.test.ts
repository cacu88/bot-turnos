import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, describe, test } from "node:test";

process.env.DATABASE_URL = `file:${join(mkdtempSync(join(tmpdir(), "whatsapp-")), "test.db")}`;

const { migrate } = await import("drizzle-orm/libsql/migrator");
const { db } = await import("../src/db/index.ts");
const { isFromWhatsApp, parseWhatsApp, sendWhatsApp, sendWhatsAppTyping, verifyWebhook, whatsappPayload } = await import("../src/lib/whatsapp.ts");
const { canStartChat } = await import("../src/lib/channels.ts");
const { MENU, handleIncoming } = await import("../src/lib/bot.ts");
type Button = import("../src/lib/bot.ts").Button;

// Así llega un aviso de Meta (recortado a lo que usamos).
const webhook = (messages: unknown[], contacts = [{ wa_id: "59899111222", profile: { name: "Ana Pérez" } }]) => ({
  object: "whatsapp_business_account",
  entry: [{ id: "1", changes: [{ field: "messages", value: { messaging_product: "whatsapp", contacts, messages } }] }],
});
const textMsg = (id: string, body: string) => ({ id, from: "59899111222", timestamp: "1", type: "text", text: { body } });

before(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
});

describe("mensajes de WhatsApp", () => {
  test("traduce un mensaje de texto (con el primer nombre del perfil)", () => {
    assert.deepEqual(parseWhatsApp(webhook([textMsg("wamid.A", "hola")])), [
      { id: "whatsapp:wamid.A", chatId: "whatsapp:59899111222", name: "Ana", text: "hola" },
    ]);
  });

  test("botón tocado → action, sin texto", () => {
    const tap = { id: "wamid.B", from: "59899111222", type: "interactive", interactive: { type: "button_reply", button_reply: { id: "book:7", title: "✅ Reservar" } } };
    const [msg] = parseWhatsApp(webhook([tap]));
    assert.equal(msg.action, "book:7");
    assert.equal(msg.text, null);
  });

  test("foto o audio → texto null (el bot avisa que solo entiende texto)", () => {
    const [msg] = parseWhatsApp(webhook([{ id: "wamid.C", from: "59899111222", type: "image", image: { id: "x" } }]));
    assert.equal(msg.text, null);
    assert.equal(msg.action, undefined);
  });

  test("varios mensajes en un aviso; avisos de 'leído' y basura se ignoran", () => {
    assert.equal(parseWhatsApp(webhook([textMsg("wamid.D", "uno"), textMsg("wamid.E", "dos")])).length, 2);
    const statuses = { object: "whatsapp_business_account", entry: [{ changes: [{ value: { statuses: [{ id: "wamid.A", status: "read" }] } }] }] };
    assert.deepEqual(parseWhatsApp(statuses), []);
    assert.deepEqual(parseWhatsApp({ object: "page" }), []);
    assert.deepEqual(parseWhatsApp(null), []);
  });

  test("sin perfil (o con nombre vacío), el nombre queda vacío", () => {
    assert.equal(parseWhatsApp(webhook([textMsg("wamid.F", "hola")], []))[0].name, null);
    assert.equal(parseWhatsApp(webhook([textMsg("wamid.F", "hola")], [{ wa_id: "59899111222", profile: { name: " " } }]))[0].name, null);
    assert.equal(parseWhatsApp(webhook([textMsg("wamid.F", "hola")], [{ wa_id: "59899111222", profile: {} }] as never))[0].name, null);
  });

  test("un mensaje raro no hace perder los demás del mismo aviso", () => {
    const msgs = parseWhatsApp(webhook([{ id: "wamid.X", type: "text" }, textMsg("wamid.Y", "hola")]));
    assert.deepEqual(msgs.map((m) => m.id), ["whatsapp:wamid.Y"]);
  });
});

describe("seguridad del webhook", () => {
  const secret = "secreto-de-la-app";
  const body = JSON.stringify(webhook([textMsg("wamid.G", "hola")]));
  const sign = (text: string, key = secret) => `sha256=${createHmac("sha256", key).update(text).digest("hex")}`;

  test("acepta solo lo firmado por Meta con el secreto de la app", () => {
    assert.equal(isFromWhatsApp(body, sign(body), secret), true);
    assert.equal(isFromWhatsApp(body, sign(body, "otro"), secret), false); // otra clave
    assert.equal(isFromWhatsApp(body + " ", sign(body), secret), false); // cuerpo alterado
    assert.equal(isFromWhatsApp(body, null, secret), false);
    assert.equal(isFromWhatsApp(body, "sha256=corta", secret), false);
    assert.equal(isFromWhatsApp(body, sign(body), ""), false); // sin secreto configurado: nada
  });

  test("verificación inicial: devuelve el challenge solo con el token correcto", () => {
    const params = (token: string) => new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": token, "hub.challenge": "1234" });
    assert.equal(verifyWebhook(params("mi-token"), "mi-token"), "1234");
    assert.equal(verifyWebhook(params("otro"), "mi-token"), null);
    assert.equal(verifyWebhook(params(""), ""), null);
  });
});

describe("envío", () => {
  test("texto simple", () => {
    assert.deepEqual(whatsappPayload("whatsapp:59899111222", "hola"), { messaging_product: "whatsapp", to: "59899111222", type: "text", text: { body: "hola" } });
  });

  test("con botones: como mucho 3, títulos de hasta 20 caracteres (sin romper emojis)", () => {
    const buttons: Button[] = [
      { text: "✅ Reservar", action: "book:1" },
      { text: "✏️ Un título larguísimo que no entra", action: "change:1" },
      { text: "Tres", action: "x:3" },
      { text: "Cuatro", action: "x:4" },
    ];
    const payload = whatsappPayload("whatsapp:59899111222", "¿Lo confirmo?", buttons);
    assert.equal(payload.type, "interactive");
    const sent = ("interactive" in payload && payload.interactive?.action.buttons) || [];
    assert.equal(sent.length, 3);
    assert.deepEqual(sent[0], { type: "reply", reply: { id: "book:1", title: "✅ Reservar" } });
    assert.ok(sent.every((b) => Array.from(b.reply.title).length <= 20));
    assert.match(sent[1].reply.title, /…$/);
  });

  test("el menú del saludo entra en los límites de WhatsApp", () => {
    assert.ok(MENU.length <= 3);
    assert.ok(MENU.every((b) => b.text.length <= 20), "títulos de hasta 20 caracteres");
  });

  test("manda a la API de Meta con el token, y si Meta rechaza, tira un error claro", async () => {
    process.env.WHATSAPP_PHONE_NUMBER_ID = "555";
    process.env.WHATSAPP_TOKEN = "tok";
    const calls: { url: string; init: RequestInit }[] = [];
    const ok = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
    await sendWhatsApp("whatsapp:59899111222", "hola", undefined, ok);
    assert.match(calls[0].url, /graph\.facebook\.com\/v\d+\.0\/555\/messages$/);
    assert.equal((calls[0].init.headers as Record<string, string>).authorization, "Bearer tok");

    await sendWhatsAppTyping("whatsapp:wamid.H", ok);
    assert.deepEqual(JSON.parse(String(calls[1].init.body)), { messaging_product: "whatsapp", status: "read", message_id: "wamid.H", typing_indicator: { type: "text" } });

    const rejected = (async () => new Response(JSON.stringify({ error: { message: "Re-engagement message", code: 131047 } }), { status: 400 })) as typeof fetch;
    await assert.rejects(sendWhatsApp("whatsapp:59899111222", "hola", undefined, rejected), /WhatsApp 400: Re-engagement message \(código 131047\)/);
  });
});

describe("el bot por WhatsApp", () => {
  test("responde por el mismo chat de WhatsApp, con el menú del saludo", async () => {
    const sent: { chatId: string; text: string; buttons?: Button[] }[] = [];
    const send = async (chatId: string, text: string, buttons?: Button[]) => {
      sent.push({ chatId, text, buttons });
    };
    const [msg] = parseWhatsApp(webhook([textMsg("wamid.I", "/start")]));
    await handleIncoming(msg, send, { ai: () => async () => "no se usa" });
    assert.equal(sent[0].chatId, "whatsapp:59899111222");
    assert.match(sent[0].text, /Hola Ana/);
    assert.deepEqual(sent[0].buttons, MENU);
  });

  test("el primer mensaje de un chat (no hay botón 'Iniciar') lleva el menú; los siguientes no", async () => {
    const sent: { text: string; buttons?: Button[] }[] = [];
    const send = async (_chatId: string, text: string, buttons?: Button[]) => {
      sent.push({ text, buttons });
    };
    const ai = () => async () => "¡Hola! ¿En qué te ayudo?";
    const chat = (id: string, body: string) => ({ ...textMsg(id, body), from: "59899333444" });
    await handleIncoming(parseWhatsApp(webhook([chat("wamid.J", "hola")], []))[0], send, { ai });
    await handleIncoming(parseWhatsApp(webhook([chat("wamid.K", "precios?")], []))[0], send, { ai });
    assert.deepEqual(sent[0].buttons, MENU);
    assert.equal(sent[1].buttons, undefined);
  });

  test("escribir 'menú' muestra el saludo con los botones (sin IA)", async () => {
    const { isMenuRequest } = await import("../src/lib/bot.ts");
    for (const t of ["/start", "menu", "Menú", " MENU ", "menú 🙂", "menu!"]) assert.equal(isMenuRequest(t), true, t);
    for (const t of ["el menú de precios", "menudo", "hola"]) assert.equal(isMenuRequest(t), false, t);
  });

  test("el bot no puede escribir primero por WhatsApp (sí por Telegram)", () => {
    assert.equal(canStartChat("whatsapp:59899111222"), false);
    assert.equal(canStartChat("telegram:1"), true);
  });
});
