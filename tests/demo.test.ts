import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";

// demo.ts no usa la base, pero agenda.ts la abre al importarse.
process.env.DATABASE_URL = `file:${join(mkdtempSync(join(tmpdir(), "demo-")), "test.db")}`;

const { demoAgenda, demoBlockedDays, demoNow, demoWeek } = await import("../src/lib/demo.ts");
const { business } = await import("../src/lib/business.ts");

// Una semana entera: hoy cae cada día de la semana (8/12/2026 es martes).
const TODAYS = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"];

describe("panel de ejemplo", () => {
  for (const today of TODAYS) {
    test(`hoy ${today}: cada día abierto de la semana tiene turnos válidos y los cerrados ninguno`, () => {
      const week = demoWeek(today);
      assert.equal(week.length, 7);
      for (const d of week) {
        const items = demoAgenda(d.date, today);
        assert.equal(items.length > 0, !d.closed, d.date);
        assert.equal(new Set(items.map((a) => a.customerName)).size, items.length, "sin nombres repetidos en el día");
        for (const a of items) {
          assert.ok(a.id < 0);
          assert.ok(a.time >= "10:00" && a.time <= "18:30");
          assert.equal(business.services.find((s) => s.name === a.service)?.price, a.price);
        }
      }
    });

    test(`hoy ${today}: el próximo día abierto tiene turnos por confirmar después de "ahora"`, () => {
      const firstOpen = demoWeek(today).find((d) => !d.closed)!;
      const pending = demoAgenda(firstOpen.date, today).filter((a) => !a.confirmed && a.startsAt > demoNow(today));
      assert.ok(pending.length > 0);
    });
  }

  test("el día bloqueado de ejemplo es un día abierto, sin turnos y fuera de la semana", () => {
    const [blocked] = demoBlockedDays("2026-12-08");
    assert.ok(blocked.date > "2026-12-14");
    assert.deepEqual(demoAgenda(blocked.date, "2026-12-08"), []);
  });
});
