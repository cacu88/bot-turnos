import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, beforeEach, describe, test } from "node:test";

process.env.DATABASE_URL = `file:${join(mkdtempSync(join(tmpdir(), "recordatorios-")), "test.db")}`;

const { migrate } = await import("drizzle-orm/libsql/migrator");
const { eq } = await import("drizzle-orm");
const { db } = await import("../src/db/index.ts");
const { appointments, messages } = await import("../src/db/schema.ts");
const { uyTime } = await import("../src/lib/schedule.ts");
const { answerButton, sendReminders } = await import("../src/lib/reminders.ts");
const { handleIncoming } = await import("../src/lib/bot.ts");
const { parseUpdate } = await import("../src/lib/telegram.ts");
type Button = import("../src/lib/bot.ts").Button;

// "Ahora": jueves 10/12/2026, 18:00 de Uruguay (la hora del cron). "Mañana" = viernes 11.
const NOW = uyTime("2026-12-10", "18:00")!;
const HOUR = 3_600_000;

const sent: { chatId: string; text: string; buttons?: Button[] }[] = [];
const send = async (chatId: string, text: string, buttons?: Button[]) => {
  sent.push({ chatId, text, buttons });
};

// Turno cargado directo en la base (reservado ayer, salvo que se diga otra cosa).
async function appointment(chat: string, date: string, time: string, extra: Partial<typeof appointments.$inferInsert> = {}) {
  const startsAt = uyTime(date, time)!;
  const [row] = await db
    .insert(appointments)
    .values({ chatId: chat, customerName: "Ana", service: "Corte de pelo", startsAt, endsAt: startsAt + 30 * 60_000, createdAt: NOW - 24 * HOUR, ...extra })
    .returning();
  return row;
}

before(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
});
beforeEach(async () => {
  sent.length = 0;
  await db.delete(appointments);
});

describe("recordatorios", () => {
  test("solo a los turnos de mañana, activos y reservados hace rato", async () => {
    const tomorrow = await appointment("telegram:1", "2026-12-11", "10:00");
    await appointment("telegram:2", "2026-12-10", "18:30"); // hoy
    await appointment("telegram:3", "2026-12-12", "10:00"); // pasado mañana
    await appointment("telegram:4", "2026-12-11", "11:00", { cancelledAt: NOW - HOUR }); // cancelado
    await appointment("telegram:5", "2026-12-11", "12:00", { createdAt: NOW - HOUR }); // recién reservado

    assert.deepEqual(await sendReminders(send, NOW), { sent: 1, failed: 0 });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].chatId, "telegram:1");
    assert.match(sent[0].text, /mañana, viernes, 11 de diciembre a las 10:00/);
    assert.deepEqual(sent[0].buttons?.map((b) => b.action), [`confirm:${tomorrow.id}`, `cancel:${tomorrow.id}`]);
  });

  test("turno de mañana a primera hora (00:00) y no el de pasado mañana a medianoche", async () => {
    await appointment("telegram:1", "2026-12-11", "00:00");
    await appointment("telegram:2", "2026-12-12", "00:00");
    await sendReminders(send, NOW);
    assert.deepEqual(sent.map((s) => s.chatId), ["telegram:1"]);
  });

  test("no se manda dos veces aunque el cron corra de nuevo", async () => {
    await appointment("telegram:1", "2026-12-11", "10:00");
    await sendReminders(send, NOW);
    assert.deepEqual(await sendReminders(send, NOW + 60_000), { sent: 0, failed: 0 });
    assert.equal(sent.length, 1);
  });

  test("dos crons a la vez: un solo recordatorio", async () => {
    await appointment("telegram:1", "2026-12-11", "10:00");
    await Promise.all([sendReminders(send, NOW), sendReminders(send, NOW)]);
    assert.equal(sent.length, 1);
  });

  test("si Telegram falla, queda para reintentar", async () => {
    const a = await appointment("telegram:1", "2026-12-11", "10:00");
    const broken = async () => {
      throw new Error("Forbidden: bot was blocked by the user");
    };
    assert.deepEqual(await sendReminders(broken, NOW), { sent: 0, failed: 1 });
    const [row] = await db.select().from(appointments).where(eq(appointments.id, a.id));
    assert.equal(row.reminderSentAt, null);
    assert.deepEqual(await sendReminders(send, NOW), { sent: 1, failed: 0 });
  });

  test("reservado hace 3 horas para mañana: sí recibe (el cron no tiene otra chance)", async () => {
    await appointment("telegram:6", "2026-12-11", "12:00", { createdAt: NOW - 3 * HOUR });
    assert.deepEqual(await sendReminders(send, NOW), { sent: 1, failed: 0 });
  });

  test("si un turno se cancela mientras se manda la tanda, no se le recuerda", async () => {
    await appointment("telegram:1", "2026-12-11", "10:00");
    const later = await appointment("telegram:2", "2026-12-11", "11:00");
    const cancelSecondOnFirstSend = async (chatId: string, text: string, buttons?: Button[]) => {
      if (chatId === "telegram:1") await db.update(appointments).set({ cancelledAt: NOW }).where(eq(appointments.id, later.id));
      await send(chatId, text, buttons);
    };
    assert.deepEqual(await sendReminders(cancelSecondOnFirstSend, NOW), { sent: 1, failed: 0 });
    assert.deepEqual(sent.map((s) => s.chatId), ["telegram:1"]);
  });

  test("con includeRecent (para probar en local) incluye los recién reservados", async () => {
    await appointment("telegram:5", "2026-12-11", "12:00", { createdAt: NOW - 60_000 });
    assert.deepEqual(await sendReminders(send, NOW, { includeRecent: true }), { sent: 1, failed: 0 });
  });

  test("turno ya confirmado (ej: por teléfono): no le pregunta de nuevo, solo ofrece 'No puedo ir'", async () => {
    const a = await appointment("telegram:8", "2026-12-11", "10:00", { confirmedAt: NOW - HOUR });
    await sendReminders(send, NOW);
    assert.match(sent[0].text, /Te esperamos mañana, viernes, 11 de diciembre a las 10:00/);
    assert.doesNotMatch(sent[0].text, /confirmás/);
    assert.deepEqual(sent[0].buttons, [{ text: "❌ No puedo ir", action: `cancel:${a.id}` }]);
    // "No puedo ir" cancela como siempre.
    const answer = await answerButton("telegram:8", `cancel:${a.id}`, NOW + 1);
    assert.match(answer.reply, /cancelé tu turno/);
    assert.equal(answer.effects.cancelled?.id, a.id);
  });

  test("a quien no se le puede escribir primero (WhatsApp) no se le manda ni se marca", async () => {
    const wa = await appointment("whatsapp:59899111222", "2026-12-11", "10:00");
    await appointment("telegram:9", "2026-12-11", "11:00");
    const result = await sendReminders(send, NOW, { canReach: (chatId) => !chatId.startsWith("whatsapp:") });
    assert.deepEqual(result, { sent: 1, failed: 0 });
    assert.deepEqual(sent.map((m) => m.chatId), ["telegram:9"]);
    const [row] = await db.select().from(appointments).where(eq(appointments.id, wa.id));
    assert.equal(row.reminderSentAt, null);
  });

  test("el recordatorio queda en la charla (para que la IA entienda si contestan escribiendo)", async () => {
    await appointment("telegram:77", "2026-12-11", "10:00");
    await sendReminders(send, NOW);
    const history = await db.select().from(messages).where(eq(messages.chatId, "telegram:77"));
    assert.equal(history.length, 1);
    assert.equal(history[0].role, "bot");
  });
});

describe("botones del recordatorio", () => {
  test("Confirmo: marca el turno y avisa al dueño una sola vez", async () => {
    const a = await appointment("telegram:1", "2026-12-11", "10:00");
    const first = await answerButton("telegram:1", `confirm:${a.id}`, NOW);
    assert.match(first.reply, /te esperamos/);
    assert.equal(first.effects.confirmed?.id, a.id);
    const again = await answerButton("telegram:1", `confirm:${a.id}`, NOW + 1);
    assert.equal(again.effects.confirmed, undefined);
    const [row] = await db.select().from(appointments).where(eq(appointments.id, a.id));
    assert.equal(row.confirmedAt, NOW);
  });

  test("Cancelar: cancela y libera el horario", async () => {
    const a = await appointment("telegram:1", "2026-12-11", "10:00");
    const r = await answerButton("telegram:1", `cancel:${a.id}`, NOW);
    assert.match(r.reply, /cancelé tu turno/);
    assert.equal(r.effects.cancelled?.id, a.id);
    const [row] = await db.select().from(appointments).where(eq(appointments.id, a.id));
    assert.equal(row.cancelledAt, NOW);
  });

  test("Confirmo después de cancelar: no lo revive ni avisa", async () => {
    const a = await appointment("telegram:1", "2026-12-11", "10:00");
    await answerButton("telegram:1", `cancel:${a.id}`, NOW);
    const r = await answerButton("telegram:1", `confirm:${a.id}`, NOW + 1);
    assert.match(r.reply, /ya no está activo/);
    assert.deepEqual(r.effects, {});
    const [row] = await db.select().from(appointments).where(eq(appointments.id, a.id));
    assert.equal(row.confirmedAt, null);
  });

  test("Confirmo y Cancelar a la vez: el turno termina cancelado y cada aviso sale una vez", async () => {
    const a = await appointment("telegram:1", "2026-12-11", "10:00");
    const [c, k] = await Promise.all([answerButton("telegram:1", `confirm:${a.id}`, NOW), answerButton("telegram:1", `cancel:${a.id}`, NOW)]);
    const [row] = await db.select().from(appointments).where(eq(appointments.id, a.id));
    assert.equal(row.cancelledAt, NOW);
    assert.equal(k.effects.cancelled?.id, a.id);
    // Si "Confirmo" llegó después de cancelar, no dice "te esperamos".
    if (!c.effects.confirmed) assert.match(c.reply, /ya no está activo/);
  });

  test("Cancelar dos veces: la segunda no dice 'cancelé' ni avisa de nuevo", async () => {
    const a = await appointment("telegram:1", "2026-12-11", "10:00");
    await answerButton("telegram:1", `cancel:${a.id}`, NOW);
    const again = await answerButton("telegram:1", `cancel:${a.id}`, NOW + 1);
    assert.match(again.reply, /ya no está activo/);
    assert.deepEqual(again.effects, {});
  });

  test("nadie puede tocar el turno de otro (aunque invente el botón)", async () => {
    const a = await appointment("telegram:1", "2026-12-11", "10:00");
    const r = await answerButton("telegram:666", `cancel:${a.id}`, NOW);
    assert.match(r.reply, /ya no está activo/);
    const [row] = await db.select().from(appointments).where(eq(appointments.id, a.id));
    assert.equal(row.cancelledAt, null);
  });

  test("turno ya cancelado o ya pasado: no hace nada", async () => {
    const cancelled = await appointment("telegram:1", "2026-12-11", "10:00", { cancelledAt: NOW - HOUR });
    const past = await appointment("telegram:1", "2026-12-10", "10:00");
    for (const action of [`confirm:${cancelled.id}`, `cancel:${past.id}`]) {
      const r = await answerButton("telegram:1", action, NOW);
      assert.match(r.reply, /ya no está activo/);
      assert.deepEqual(r.effects, {});
    }
  });

  test("botón desconocido o mal armado", async () => {
    for (const action of ["borrar:1", "cancel:abc", "cancel:1; drop table"]) {
      assert.match((await answerButton("telegram:1", action, NOW)).reply, /No entendí ese botón/);
    }
  });
});

describe("botones por Telegram", () => {
  const press = (updateId: number, chat: number, data: string) =>
    parseUpdate({ update_id: updateId, callback_query: { id: "cb1", data, from: { first_name: "Ana" }, message: { chat: { id: chat }, message_id: 5 } } });

  test("traduce un botón tocado", () => {
    assert.deepEqual(press(9, 42, "confirm:3"), { id: "telegram:9", chatId: "telegram:42", text: null, name: "Ana", action: "confirm:3" });
  });

  test("tocar el botón: responde al cliente y avisa al dueño", async () => {
    const a = await appointment("telegram:42", "2026-12-11", "10:00");
    const result = await handleIncoming(press(500, 42, `cancel:${a.id}`)!, send, { now: NOW, ownerChatId: "telegram:999" });
    assert.equal(result, "replied");
    assert.deepEqual(sent.map((s) => s.chatId), ["telegram:42", "telegram:999"]);
    assert.match(sent[1].text, /❌ Cancelado: Ana · Corte de pelo/);
  });

  test("si falla la respuesta al cliente, al dueño igual le llega el aviso", async () => {
    const a = await appointment("telegram:43", "2026-12-11", "10:00");
    const flaky = async (chatId: string, text: string) => {
      if (chatId === "telegram:43") throw new Error("Telegram 502");
      sent.push({ chatId, text });
    };
    await assert.rejects(handleIncoming(press(502, 43, `cancel:${a.id}`)!, flaky, { now: NOW, ownerChatId: "telegram:999" }));
    assert.deepEqual(sent.map((s) => s.chatId), ["telegram:999"]);
    assert.match(sent[0].text, /❌ Cancelado/);
  });

  test("el mismo toque repetido por Telegram se procesa una vez", async () => {
    const a = await appointment("telegram:42", "2026-12-11", "10:00");
    const msg = press(501, 42, `confirm:${a.id}`)!;
    await handleIncoming(msg, send, { now: NOW, ownerChatId: "telegram:999" });
    assert.equal(await handleIncoming(msg, send, { now: NOW, ownerChatId: "telegram:999" }), "duplicate");
    assert.equal(sent.filter((s) => s.chatId === "telegram:999").length, 1);
  });
});
