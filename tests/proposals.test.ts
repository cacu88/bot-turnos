import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, beforeEach, describe, test } from "node:test";

process.env.DATABASE_URL = `file:${join(mkdtempSync(join(tmpdir(), "propuestas-")), "test.db")}`;

const { migrate } = await import("drizzle-orm/libsql/migrator");
const { db } = await import("../src/db/index.ts");
const { appointments, pendingBookings } = await import("../src/db/schema.ts");
const { uyTime, book } = await import("../src/lib/schedule.ts");
const { answerProposal, propose } = await import("../src/lib/proposals.ts");

// "Ahora": jueves 10/12/2026, 09:00 de Uruguay. El sábado 12 abre.
const NOW = uyTime("2026-12-10", "09:00")!;
const HOUR = 3_600_000;
const sat11 = { date: "2026-12-12", time: "11:00", service: "Corte de pelo", name: "Ana" };

async function proposalId(chatId: string, input = sat11, now = NOW): Promise<number> {
  const r = await propose(chatId, input, now);
  assert.ok(r.proposal, "tendría que armar la propuesta");
  return r.proposal.id;
}
const active = async () => (await db.select().from(appointments)).filter((a) => a.cancelledAt === null);

before(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
});
beforeEach(async () => {
  await db.delete(appointments);
  await db.delete(pendingBookings);
});

describe("reserva por WhatsApp", () => {
  test("al reservar avisa que no hay recordatorio (el bot no puede escribir primero)", async () => {
    const id = await proposalId("whatsapp:59899111222");
    const r = await answerProposal("whatsapp:59899111222", `book:${id}`, NOW);
    assert.match(r.reply, /^¡Listo! Tu turno quedó reservado/);
    assert.match(r.reply, /Si al final no podés venir, escribime/);
  });

  test("por Telegram no hace falta (le llega el recordatorio)", async () => {
    const id = await proposalId("telegram:1");
    assert.doesNotMatch((await answerProposal("telegram:1", `book:${id}`, NOW)).reply, /escribime/);
  });
});

describe("propuesta", () => {
  test("valida igual que una reserva: horario ocupado o inventado → error, sin propuesta", async () => {
    await book("telegram:otro", sat11, NOW);
    const r = await propose("telegram:1", sat11, NOW);
    assert.equal(r.ok, false);
    assert.equal((await db.select().from(pendingBookings)).length, 0);
    assert.equal((await propose("telegram:1", { ...sat11, time: "03:00" }, NOW)).ok, false);
  });

  test("una propuesta nueva anula los botones de la anterior", async () => {
    const first = await proposalId("telegram:1");
    await proposalId("telegram:1", { ...sat11, time: "12:00" });
    const r = await answerProposal("telegram:1", `book:${first}`, NOW);
    assert.match(r.reply, /ya no vale/);
    assert.equal((await active()).length, 0);
  });
});

describe("botones de la propuesta", () => {
  test("✏️ Cambiar: no reserva y pregunta qué cambiar; después ✅ ya no vale", async () => {
    const id = await proposalId("telegram:1");
    assert.match((await answerProposal("telegram:1", `change:${id}`, NOW)).reply, /qué querés cambiar/);
    assert.match((await answerProposal("telegram:1", `book:${id}`, NOW)).reply, /ya no vale/);
    assert.equal((await active()).length, 0);
  });

  test("nadie puede usar la propuesta de otro chat", async () => {
    const id = await proposalId("telegram:1");
    const r = await answerProposal("telegram:666", `book:${id}`, NOW);
    assert.match(r.reply, /ya no vale/);
    assert.equal((await active()).length, 0);
  });

  test("dos toques a la vez: una sola reserva", async () => {
    const id = await proposalId("telegram:1");
    const results = await Promise.all([answerProposal("telegram:1", `book:${id}`, NOW), answerProposal("telegram:1", `book:${id}`, NOW)]);
    assert.equal(results.filter((r) => r.effects.booked).length, 1);
    assert.equal((await active()).length, 1);
  });

  test("propuesta vencida (más de 2 horas): no reserva", async () => {
    const id = await proposalId("telegram:1");
    const r = await answerProposal("telegram:1", `book:${id}`, NOW + 3 * HOUR);
    assert.match(r.reply, /ya no vale/);
    assert.equal((await active()).length, 0);
  });

  test("si otro ocupó el horario mientras lo pensaba: ofrece los 3 más cercanos ese día", async () => {
    const id = await proposalId("telegram:1");
    await book("telegram:rápido", sat11, NOW);
    const r = await answerProposal("telegram:1", `book:${id}`, NOW + 60_000);
    assert.equal(r.reply, "Uy, las 11:00 se ocupó recién 😕 Ese día quedan libres: 10:00, 10:30, 11:30. ¿Te sirve alguno?");
    assert.equal(r.effects.booked, undefined);
  });

  test("si ya tiene un turno: se lo dice en segunda persona", async () => {
    const id = await proposalId("telegram:1");
    await book("telegram:1", { ...sat11, time: "15:00" }, NOW);
    const r = await answerProposal("telegram:1", `book:${id}`, NOW + 60_000);
    assert.match(r.reply, /^No pude reservarlo: ya tenés un turno reservado: Corte de pelo el sábado, 12 de diciembre a las 15:00\. Para otro, primero tenés que cancelar ese\./);
  });

  test("botón mal armado", async () => {
    for (const action of ["book:", "book:abc", "book:1:2"]) {
      assert.match((await answerProposal("telegram:1", action, NOW)).reply, /No entendí ese botón/);
    }
  });
});
