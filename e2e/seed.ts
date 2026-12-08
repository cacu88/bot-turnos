// Base de datos de las pruebas de pantalla (se rehace en cada corrida).
// Mañana (hora de Uruguay): Ana a las 10:00 (confirmó) y Beto a las 11:00.
import { mkdirSync, rmSync } from "node:fs";
import { migrate } from "drizzle-orm/libsql/migrator";

process.env.DATABASE_URL = "file:e2e/.tmp/e2e.db";
rmSync("e2e/.tmp", { recursive: true, force: true });
mkdirSync("e2e/.tmp", { recursive: true });

const { db } = await import("../src/db/index.ts");
const { appointments } = await import("../src/db/schema.ts");
const { addDays } = await import("../src/lib/agenda.ts");
const { formatUy, uyTime } = await import("../src/lib/schedule.ts");

await migrate(db, { migrationsFolder: "drizzle" });
const now = Date.now();
const tomorrow = addDays(formatUy(now).date, 1)!;
for (const [chatId, customerName, time, confirmed] of [
  ["telegram:1", "Ana", "10:00", true],
  ["telegram:2", "Beto", "11:00", false],
] as const) {
  const startsAt = uyTime(tomorrow, time)!;
  await db.insert(appointments).values({
    chatId,
    customerName,
    service: "Corte de pelo",
    startsAt,
    endsAt: startsAt + 30 * 60_000,
    createdAt: now,
    confirmedAt: confirmed ? now : null,
  });
}
console.log(`🌱 Base de prueba lista (turnos para ${tomorrow})`);
