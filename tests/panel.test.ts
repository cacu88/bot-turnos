import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, beforeEach, describe, test } from "node:test";

process.env.DATABASE_URL = `file:${join(mkdtempSync(join(tmpdir(), "panel-")), "test.db")}`;

const { migrate } = await import("drizzle-orm/libsql/migrator");
const { db } = await import("../src/db/index.ts");
const { appointments, blockedDays, loginFailures, messages } = await import("../src/db/schema.ts");
const { freeSlots, uyTime } = await import("../src/lib/schedule.ts");
const agenda = await import("../src/lib/agenda.ts");
const auth = await import("../src/lib/panel-auth.ts");

// "Ahora": jueves 10/12/2026, 09:00 de Uruguay.
const NOW = uyTime("2026-12-10", "09:00")!;
const DAY = 24 * 3_600_000;
const PASSWORD = "una-clave-bien-larga";

const sent: { chatId: string; text: string }[] = [];
const send = async (chatId: string, text: string) => {
  sent.push({ chatId, text });
};

async function appointment(chatId: string, date: string, time: string, extra: Partial<typeof appointments.$inferInsert> = {}) {
  const startsAt = uyTime(date, time)!;
  const [row] = await db
    .insert(appointments)
    .values({ chatId, customerName: "Ana", service: "Corte de pelo", startsAt, endsAt: startsAt + 30 * 60_000, createdAt: NOW - DAY, ...extra })
    .returning();
  return row;
}

before(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
});
beforeEach(async () => {
  sent.length = 0;
  await db.delete(appointments);
  await db.delete(blockedDays);
});

describe("login del panel", () => {
  test("contraseña corta o vacía: panel apagado", () => {
    assert.equal(auth.panelPassword(undefined), null);
    assert.equal(auth.panelPassword("corta"), null);
    assert.equal(auth.panelPassword(PASSWORD), PASSWORD);
  });

  test("compara la contraseña exacta", () => {
    assert.equal(auth.passwordMatches(PASSWORD, PASSWORD), true);
    assert.equal(auth.passwordMatches(PASSWORD + " ", PASSWORD), false);
    assert.equal(auth.passwordMatches("", PASSWORD), false);
  });

  test("la sesión vale hasta que vence", () => {
    const token = auth.createSession(PASSWORD, NOW);
    assert.equal(auth.isValidSession(token, PASSWORD, NOW + DAY), true);
    assert.equal(auth.isValidSession(token, PASSWORD, NOW + auth.SESSION_DAYS * DAY + 1), false);
  });

  test("no se puede fabricar ni estirar una sesión", () => {
    const token = auth.createSession(PASSWORD, NOW);
    const [expires, sig] = token.split(".");
    const later = String(Number(expires) + 365 * DAY);
    assert.equal(auth.isValidSession(`${later}.${sig}`, PASSWORD, NOW), false); // cambiarle la fecha
    assert.equal(auth.isValidSession(auth.createSession("otra-clave-muy-larga", NOW), PASSWORD, NOW), false); // firmada con otra clave
    for (const bad of [undefined, "", "abc", `${expires}.`, `${expires}.${"0".repeat(64)}`]) {
      assert.equal(auth.isValidSession(bad, PASSWORD, NOW), false);
    }
  });

  test("sin contraseña configurada, ninguna sesión vale", () => {
    assert.equal(auth.isValidSession(auth.createSession(PASSWORD, NOW), null, NOW), false);
  });
});

describe("freno a quien prueba contraseñas (por IP)", () => {
  const IP = "203.0.113.7";
  test("pasados 10 fallos en 15 minutos se traba esa IP, y se destraba sola", async () => {
    await db.delete(loginFailures);
    for (let i = 0; i < auth.MAX_FAILURES - 1; i++) await auth.recordLoginFailure(IP, NOW + i);
    assert.equal(await auth.loginLocked(IP, NOW + 100), false);
    await auth.recordLoginFailure(IP, NOW + 100);
    assert.equal(await auth.loginLocked(IP, NOW + 200), true);
    assert.equal(await auth.loginLocked(IP, NOW + auth.LOCK_MINUTES * 60_000 + 200), false);
  });

  test("otra IP (el dueño) puede entrar aunque una esté trabada", async () => {
    assert.equal(await auth.loginLocked(IP, NOW + 200), true);
    assert.equal(await auth.loginLocked("198.51.100.1", NOW + 200), false);
  });

  test("no se guarda la IP real, solo un hash", async () => {
    const rows = await db.select().from(loginFailures);
    assert.ok(rows.length > 0);
    assert.ok(rows.every((r) => !r.ipHash.includes(IP) && r.ipHash === auth.ipHash(IP)));
  });

  test("los fallos viejos se borran (no acumula basura)", async () => {
    await db.delete(loginFailures);
    await auth.recordLoginFailure(IP, NOW - 2 * DAY);
    await auth.recordLoginFailure(IP, NOW);
    assert.equal((await db.select().from(loginFailures)).length, 1);
  });

  test("toma la IP del visitante del primer valor de x-forwarded-for", () => {
    assert.equal(auth.clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" })), "203.0.113.7");
    assert.equal(auth.clientIp(new Headers({ "x-real-ip": "198.51.100.1" })), "198.51.100.1");
    assert.equal(auth.clientIp(new Headers()), "desconocida");
  });
});

describe("agenda del dueño", () => {
  test("turnos activos del día, en orden, con estado de confirmación", async () => {
    await appointment("telegram:1", "2026-12-12", "15:00");
    await appointment("telegram:2", "2026-12-12", "10:00", { confirmedAt: NOW });
    await appointment("telegram:3", "2026-12-12", "11:00", { cancelledAt: NOW });
    await appointment("telegram:4", "2026-12-13", "10:00");
    const day = await agenda.dayAgenda("2026-12-12");
    assert.deepEqual(day.map((a) => [a.time, a.confirmed]), [["10:00", true], ["15:00", false]]);
    assert.deepEqual(await agenda.dayAgenda("no-es-fecha"), []);
  });

  test("números del día: total, confirmados y facturación estimada", async () => {
    await appointment("telegram:1", "2026-12-12", "10:00", { confirmedAt: NOW });
    await appointment("telegram:2", "2026-12-12", "11:00", { service: "Corte y barba" });
    assert.deepEqual(agenda.dayStats(await agenda.dayAgenda("2026-12-12")), { total: 2, confirmed: 1, revenue: 450 + 650 });
    assert.deepEqual(agenda.dayStats([]), { total: 0, confirmed: 0, revenue: 0 });
  });

  test("resumen de la semana: cuenta turnos y marca bloqueados", async () => {
    await appointment("telegram:1", "2026-12-11", "10:00");
    await appointment("telegram:2", "2026-12-11", "11:00");
    await agenda.blockDay("2026-12-12", "Feriado", NOW);
    const week = await agenda.weekSummary("2026-12-10");
    assert.equal(week.length, 7);
    assert.deepEqual(week.slice(0, 3).map((d) => [d.date, d.count, d.blocked]), [["2026-12-10", 0, false], ["2026-12-11", 2, false], ["2026-12-12", 0, true]]);
    // Domingo 13 y lunes 14 el local no abre.
    assert.deepEqual(week.map((d) => d.closed), [false, false, false, true, true, false, false]);
  });

  test("fechas: suma días cruzando mes y año, y rechaza las inexistentes", () => {
    assert.equal(agenda.addDays("2026-12-31", 1), "2027-01-01");
    assert.equal(agenda.addDays("2026-03-01", -1), "2026-02-28");
    assert.equal(agenda.isValidDate("2026-02-30"), false);
    assert.equal(agenda.isValidDate("2026-12-10"), true);
    assert.equal(agenda.isValidDate("2026-02-29"), false); // 2026 no es bisiesto
  });
});

describe("el dueño confirma un turno a mano", () => {
  test("marca confirmado una sola vez", async () => {
    const a = await appointment("telegram:60", "2026-12-12", "10:00");
    assert.equal(await agenda.confirmByOwner(a.id, NOW), true);
    assert.equal(await agenda.confirmByOwner(a.id, NOW + 1), false);
    assert.equal((await agenda.dayAgenda("2026-12-12"))[0].confirmed, true);
  });

  test("no confirma turnos cancelados, ya empezados o inexistentes", async () => {
    const cancelled = await appointment("telegram:61", "2026-12-12", "10:00", { cancelledAt: NOW });
    const started = await appointment("telegram:62", "2026-12-10", "08:00");
    for (const id of [cancelled.id, started.id, 99999]) assert.equal(await agenda.confirmByOwner(id, NOW), false);
  });

  test("cada turno trae su precio", async () => {
    await appointment("telegram:63", "2026-12-12", "10:00", { service: "Arreglo de barba" });
    assert.equal((await agenda.dayAgenda("2026-12-12"))[0].price, 300);
  });

  test("cada turno dice por qué canal reservó", async () => {
    await appointment("whatsapp:59899111222", "2026-12-12", "11:00");
    await appointment("telegram:64", "2026-12-12", "12:00");
    assert.deepEqual((await agenda.dayAgenda("2026-12-12")).map((a) => a.channel), ["WhatsApp", "Telegram"]);
  });
});

describe("el dueño cancela un turno", () => {
  test("libera el horario y le avisa al cliente (queda en la charla)", async () => {
    const a = await appointment("telegram:50", "2026-12-12", "10:00");
    assert.deepEqual(await agenda.cancelByOwner(a.id, send, NOW), { ok: true, notified: true });
    assert.equal(sent[0].chatId, "telegram:50");
    assert.match(sent[0].text, /tuvimos que cancelar tu turno de Corte de pelo del sábado, 12 de diciembre a las 10:00/);
    const free = (await freeSlots("2026-12-12", "Corte de pelo", NOW)) as unknown as { free: string[] };
    assert.ok(free.free.includes("10:00"));
    const history = (await db.select().from(messages)).filter((m) => m.chatId === "telegram:50");
    assert.equal(history.at(-1)?.role, "bot");
  });

  test("dos veces o un turno que no existe: no hace nada", async () => {
    const a = await appointment("telegram:51", "2026-12-12", "10:00");
    await agenda.cancelByOwner(a.id, send, NOW);
    assert.deepEqual(await agenda.cancelByOwner(a.id, send, NOW), { ok: false, notified: false });
    assert.deepEqual(await agenda.cancelByOwner(99999, send, NOW), { ok: false, notified: false });
    assert.equal(sent.length, 1);
  });

  test("si el aviso falla, el turno igual queda cancelado", async () => {
    const a = await appointment("telegram:52", "2026-12-12", "10:00");
    const broken = async () => {
      throw new Error("bot was blocked by the user");
    };
    assert.deepEqual(await agenda.cancelByOwner(a.id, broken, NOW), { ok: true, notified: false });
    assert.deepEqual(await agenda.dayAgenda("2026-12-12"), []);
  });

  test("WhatsApp: solo se avisa si el cliente escribió en las últimas 24 horas (si no, Meta no lo entrega)", async () => {
    const chat = "whatsapp:59899111222";
    let calls = 0;
    const counting = async () => {
      calls++;
    };
    const old = await appointment(chat, "2026-12-12", "10:00");
    await db.insert(messages).values({ chatId: chat, role: "user", text: "hola", createdAt: NOW - 25 * 3_600_000 });
    assert.deepEqual(await agenda.cancelByOwner(old.id, counting, NOW), { ok: true, notified: false });
    assert.equal(calls, 0);

    const recent = await appointment(chat, "2026-12-12", "11:00");
    await db.insert(messages).values({ chatId: chat, role: "user", text: "gracias", createdAt: NOW - 3_600_000 });
    assert.deepEqual(await agenda.cancelByOwner(recent.id, counting, NOW), { ok: true, notified: true });
    assert.equal(calls, 1);
  });

  test("WhatsApp: escribir 'menú' también abre la ventana de 24 horas para avisarle", async () => {
    const { handleIncoming } = await import("../src/lib/bot.ts");
    const chat = "whatsapp:59899555666";
    const a = await appointment(chat, "2026-12-12", "12:00");
    await handleIncoming({ id: "whatsapp:wamid.M", chatId: chat, text: "menú", name: null }, async () => {}, { now: NOW - 3_600_000 });
    let calls = 0;
    assert.deepEqual(await agenda.cancelByOwner(a.id, async () => void calls++, NOW), { ok: true, notified: true });
    assert.equal(calls, 1);
  });

  test("un turno que ya empezó no se cancela (lo controla el servidor, no la pantalla)", async () => {
    const a = await appointment("telegram:53", "2026-12-10", "08:00");
    assert.deepEqual(await agenda.cancelByOwner(a.id, send, NOW), { ok: false, notified: false });
    assert.equal(sent.length, 0);
    assert.equal((await agenda.dayAgenda("2026-12-10")).length, 1);
  });
});

describe("días bloqueados", () => {
  test("el bot no ofrece horarios un día bloqueado, y vuelve al desbloquearlo", async () => {
    assert.deepEqual(await agenda.blockDay("2026-12-12", "Vacaciones", NOW), { ok: true, existing: 0 });
    const blocked = await freeSlots("2026-12-12", "Corte de pelo", NOW);
    assert.equal((blocked as unknown as { closed: boolean }).closed, true);
    assert.equal((blocked as unknown as { motivo: string }).motivo, "Vacaciones");
    await agenda.unblockDay("2026-12-12");
    assert.equal(((await freeSlots("2026-12-12", "Corte de pelo", NOW)) as unknown as { free: string[] }).free.length > 0, true);
  });

  test("bloquear un día con turnos avisa cuántos hay (y no los cancela)", async () => {
    await appointment("telegram:1", "2026-12-12", "10:00");
    await appointment("telegram:2", "2026-12-12", "11:00");
    assert.deepEqual(await agenda.blockDay("2026-12-12", "", NOW), { ok: true, existing: 2 });
    const card = (await agenda.weekSummary("2026-12-10")).find((d) => d.date === "2026-12-12");
    assert.deepEqual([card?.blocked, card?.count], [true, 2]);
  });

  test("un día pasado bloqueado se sigue viendo como bloqueado", async () => {
    await agenda.blockDay("2026-12-11", "Feriado", NOW);
    assert.equal((await agenda.blockedDay("2026-12-11"))?.reason, "Feriado");
    assert.equal(await agenda.blockedDay("2026-12-13"), null);
  });

  test("bloquear de nuevo el mismo día actualiza el motivo", async () => {
    await agenda.blockDay("2026-12-12", "Feriado", NOW);
    await agenda.blockDay("2026-12-12", "Vacaciones", NOW);
    const list = await agenda.upcomingBlockedDays("2026-12-10");
    assert.deepEqual(list.map((b) => [b.date, b.reason]), [["2026-12-12", "Vacaciones"]]);
  });

  test("fechas pasadas o inválidas: error", async () => {
    assert.equal((await agenda.blockDay("2026-12-09", "", NOW)).ok, false);
    assert.equal((await agenda.blockDay("2026-02-30", "", NOW)).ok, false);
    assert.equal((await agenda.blockDay("mañana", "", NOW)).ok, false);
  });

  test("la lista solo muestra de hoy en adelante", async () => {
    await agenda.blockDay("2026-12-10", "", NOW);
    await agenda.blockDay("2026-12-20", "", NOW);
    assert.deepEqual((await agenda.upcomingBlockedDays("2026-12-11")).map((b) => b.date), ["2026-12-20"]);
  });
});
