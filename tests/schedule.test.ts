import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, describe, test } from "node:test";

process.env.DATABASE_URL = `file:${join(mkdtempSync(join(tmpdir(), "agenda-")), "test.db")}`;

const { migrate } = await import("drizzle-orm/libsql/migrator");
const { db } = await import("../src/db/index.ts");
const { appointments } = await import("../src/db/schema.ts");
const { book, cancel, freeSlots, uyTime, upcomingFor } = await import("../src/lib/schedule.ts");
const { bookingTools } = await import("../src/lib/tools.ts");

// "Ahora": jueves 10/12/2026 a las 09:00 de Uruguay. El sábado 12 abre; el domingo 13 y lunes 14, no.
const NOW = uyTime("2026-12-10", "09:00")!;

before(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
});

describe("fechas", () => {
  test("hora de Uruguay (UTC-3)", () => {
    assert.equal(new Date(uyTime("2026-12-12", "10:00")!).toISOString(), "2026-12-12T13:00:00.000Z");
  });
  test("fechas que no existen o mal escritas", () => {
    assert.equal(uyTime("2027-02-30", "10:00"), null);
    assert.equal(uyTime("12/12/2026", "10:00"), null);
    assert.equal(uyTime("2026-12-12", "25:00"), null);
  });
});

describe("horarios libres", () => {
  test("sábado: de 10:00 a 18:30 para un corte de 30 min", async () => {
    const r = await freeSlots("2026-12-12", "Corte de pelo", NOW);
    assert.equal(r.ok, true);
    const free = (r as unknown as { free: string[] }).free;
    assert.equal(free[0], "10:00");
    assert.equal(free.at(-1), "18:30");
    assert.equal(free.length, 18);
  });
  test("corte y barba (45 min): el último empieza 18:00 para terminar antes de las 19", async () => {
    const r = (await freeSlots("2026-12-12", "corte y barba", NOW)) as unknown as { free: string[] };
    assert.equal(r.free.at(-1), "18:00");
  });
  test("domingo y lunes cerrado", async () => {
    assert.deepEqual(await freeSlots("2026-12-13", "Corte de pelo", NOW), { ok: true, date: "2026-12-13", closed: true, free: [] });
  });
  test("hoy: no ofrece horarios con menos de 1 hora de anticipación", async () => {
    const r = (await freeSlots("2026-12-10", "Corte de pelo", uyTime("2026-12-10", "15:10")!)) as unknown as { free: string[] };
    assert.equal(r.free[0], "16:30");
  });
  test("fecha pasada, inválida o servicio inexistente: error", async () => {
    assert.equal((await freeSlots("2026-12-01", "Corte de pelo", NOW)).ok, false);
    assert.equal((await freeSlots("2027-02-30", "Corte de pelo", NOW)).ok, false);
    assert.equal((await freeSlots("2026-12-12", "Tintura", NOW)).ok, false);
  });
});

describe("reservar y cancelar", () => {
  test("reserva y el horario deja de estar libre (también los que se superponen)", async () => {
    const r = await book("chat:ana", { date: "2026-12-12", time: "10:00", service: "Corte y barba", name: "Ana" }, NOW);
    assert.equal(r.ok, true, JSON.stringify(r));
    const free = ((await freeSlots("2026-12-12", "Corte de pelo", NOW)) as unknown as { free: string[] }).free;
    // Ocupa 10:00 a 10:45: no se puede empezar a las 10:00 ni a las 10:30.
    assert.equal(free[0], "11:00");
  });
  test("horario ocupado o fuera de la agenda: no reserva", async () => {
    const r = await book("chat:beto", { date: "2026-12-12", time: "10:30", service: "Corte de pelo", name: "Beto" }, NOW);
    assert.equal(r.ok, false);
    const r2 = await book("chat:beto", { date: "2026-12-12", time: "03:00", service: "Corte de pelo", name: "Beto" }, NOW);
    assert.equal(r2.ok, false);
    const r3 = await book("chat:beto", { date: "2026-12-13", time: "10:00", service: "Corte de pelo", name: "Beto" }, NOW);
    assert.equal(r3.ok, false);
  });
  test("un turno a la vez por cliente", async () => {
    const r = await book("chat:ana", { date: "2026-12-15", time: "10:00", service: "Corte de pelo", name: "Ana" }, NOW);
    assert.equal(r.ok, false);
    assert.match((r as { error: string }).error, /Ya tiene un turno/);
  });
  test("dos clientes a la misma hora al mismo tiempo: solo uno reserva", async () => {
    const results = await Promise.all(
      ["chat:c1", "chat:c2"].map((c) => book(c, { date: "2026-12-16", time: "12:00", service: "Corte de pelo", name: c }, NOW)),
    );
    assert.deepEqual(results.map((r) => r.ok).sort(), [false, true]);
  });
  test("cancelar libera el horario y solo cancela el propio", async () => {
    assert.equal((await cancel("chat:nadie", NOW)).ok, false);
    const r = await cancel("chat:ana", NOW);
    assert.equal(r.ok, true);
    assert.equal((await upcomingFor("chat:ana", NOW)).length, 0);
    const free = ((await freeSlots("2026-12-12", "Corte de pelo", NOW)) as unknown as { free: string[] }).free;
    assert.equal(free[0], "10:00");
  });
});

describe("herramientas de la IA", () => {
  test("datos inventados o mal formados: error, sin reservar", async () => {
    const effects = {};
    const tools = bookingTools("chat:ia", effects, NOW);
    const reservar = tools.find((t) => t.name === "preparar_reserva")!;
    assert.equal((await reservar.run({ fecha: "2026-12-12" })).ok, false);
    assert.equal((await reservar.run("cualquier cosa")).ok, false);
    assert.equal((await reservar.run({ fecha: "2026-12-12", hora: "11:00", servicio: "Corte de pelo", nombre: "   " })).ok, false);
    assert.deepEqual(effects, {});
  });
  test("preparar_reserva arma la propuesta pero NO reserva", async () => {
    const effects: import("../src/lib/tools.ts").Effects = {};
    const before = (await db.select().from(appointments)).length;
    const preparar = bookingTools("chat:ia", effects, NOW).find((t) => t.name === "preparar_reserva")!;
    const r = await preparar.run({ fecha: "2026-12-17", hora: "15:00", servicio: "Arreglo de barba", nombre: "Iara" });
    assert.equal(r.ok, true);
    assert.ok(effects.proposal);
    assert.equal(effects.booked, undefined);
    assert.equal("proposal" in r, false); // la IA no ve datos internos
    assert.equal((await db.select().from(appointments)).length, before);
  });
});
