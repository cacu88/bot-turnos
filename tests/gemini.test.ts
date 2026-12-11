import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { AiUnavailable } from "../src/lib/ai.ts";
import { createGemini } from "../src/lib/gemini.ts";

// Google de mentira: cada modelo responde lo que digamos, y anotamos los pedidos.
function fakeGoogle(byModel: Record<string, () => Response>) {
  const calls: { model: string; body: Record<string, unknown>; key: string | null }[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    const model = url.match(/models\/(.+):generateContent/)![1];
    calls.push({ model, body: JSON.parse(String(init.body)), key: new Headers(init.headers).get("x-goog-api-key") });
    return byModel[model]();
  }) as typeof fetch;
  return { fetcher, calls };
}
const ok = (text: string) => () => Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
const status = (n: number) => () => new Response("{}", { status: n });

describe("Gemini", () => {
  test("arma el pedido: instrucciones, roles user/model y la clave en el header", async () => {
    const g = fakeGoogle({ a: ok("¡Hola!") });
    const ai = createGemini("CLAVE", ["a"], g.fetcher);
    const out = await ai("Sos un bot", [
      { role: "user", text: "hola" },
      { role: "bot", text: "¿qué tal?" },
      { role: "user", text: "turno" },
    ]);
    assert.equal(out, "¡Hola!");
    assert.equal(g.calls[0].key, "CLAVE");
    assert.deepEqual(g.calls[0].body, {
      systemInstruction: { parts: [{ text: "Sos un bot" }] },
      contents: [
        { role: "user", parts: [{ text: "hola" }] },
        { role: "model", parts: [{ text: "¿qué tal?" }] },
        { role: "user", parts: [{ text: "turno" }] },
      ],
      generationConfig: { thinkingConfig: { thinkingLevel: "low" } },
    });
  });

  test("razonamiento por modelo: 'minimal' en flash-lite, 'low' en el resto (3.8-flash no acepta 'minimal')", async () => {
    const g = fakeGoogle({ "gemini-3.5-flash-lite": status(503), "gemini-3.8-flash": ok("hola") });
    await createGemini("k", ["gemini-3.5-flash-lite", "gemini-3.8-flash"], g.fetcher)("s", [{ role: "user", text: "x" }]);
    assert.deepEqual(
      g.calls.map((c) => [c.model, c.body.generationConfig]),
      [
        ["gemini-3.5-flash-lite", { thinkingConfig: { thinkingLevel: "minimal" } }],
        ["gemini-3.8-flash", { thinkingConfig: { thinkingLevel: "low" } }],
      ],
    );
  });

  test("saturado (503) o sin cupo (429): prueba el siguiente modelo", async () => {
    const g = fakeGoogle({ a: status(503), b: status(429), c: ok("listo") });
    assert.equal(await createGemini("k", ["a", "b", "c"], g.fetcher)("s", [{ role: "user", text: "x" }]), "listo");
    assert.deepEqual(g.calls.map((c) => c.model), ["a", "b", "c"]);
  });

  test("todos saturados: AiUnavailable (el bot pide que prueben en un minuto)", async () => {
    const g = fakeGoogle({ a: status(503), b: status(503) });
    await assert.rejects(createGemini("k", ["a", "b"], g.fetcher)("s", [{ role: "user", text: "x" }]), AiUnavailable);
  });

  test("clave mala (400/403): error real, sin probar otros modelos", async () => {
    const g = fakeGoogle({ a: status(403), b: ok("no debería llegar") });
    await assert.rejects(createGemini("k", ["a", "b"], g.fetcher)("s", [{ role: "user", text: "x" }]), (e) => !(e instanceof AiUnavailable));
    assert.equal(g.calls.length, 1);
  });

  test("respuesta vacía: prueba el siguiente", async () => {
    const g = fakeGoogle({ a: () => Response.json({ candidates: [] }), b: ok("ok") });
    assert.equal(await createGemini("k", ["a", "b"], g.fetcher)("s", [{ role: "user", text: "x" }]), "ok");
  });
});

describe("Gemini con herramientas", () => {
  const callPart = (name: string, args: object) => ({ functionCall: { name, args, id: `id-${name}` }, thoughtSignature: "FIRMA" });
  const reply = (parts: object[]) => () => Response.json({ candidates: [{ content: { role: "model", parts } }] });
  const tool = (name: string, run: (a: unknown) => Promise<Record<string, unknown>>) => ({
    name,
    description: "d",
    parameters: { type: "object" as const, properties: {}, required: [] },
    run,
  });

  test("ejecuta la herramienta, devuelve el resultado con su id y la firma intacta", async () => {
    const answers = [reply([callPart("consultar_horarios", { fecha: "2026-12-12" })]), reply([{ text: "Hay 10:00" }])];
    const bodies: { contents: { role: string; parts: Record<string, unknown>[] }[]; tools: unknown }[] = [];
    const fetcher = (async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return answers.shift()!();
    }) as typeof fetch;
    const seenArgs: unknown[] = [];
    const ai = createGemini("k", ["a"], fetcher);
    const out = await ai("s", [{ role: "user", text: "horarios?" }], [
      tool("consultar_horarios", async (a) => {
        seenArgs.push(a);
        return { ok: true, free: ["10:00"] };
      }),
    ]);
    assert.equal(out, "Hay 10:00");
    assert.deepEqual(seenArgs, [{ fecha: "2026-12-12" }]);
    assert.ok(bodies[0].tools, "manda las herramientas");
    const second = bodies[1].contents;
    assert.equal(second[1].role, "model");
    assert.equal(second[1].parts[0].thoughtSignature, "FIRMA");
    assert.deepEqual(second[2], {
      role: "user",
      parts: [{ functionResponse: { name: "consultar_horarios", id: "id-consultar_horarios", response: { ok: true, free: ["10:00"] } } }],
    });
  });

  test("si se satura DESPUÉS de usar una herramienta, no repite todo con otro modelo", async () => {
    let runs = 0;
    const g = fakeGoogle({ a: reply([callPart("reservar_turno", {})]), b: ok("no debería llegar") });
    let callsToA = 0;
    const fetcher = (async (url: string, init: RequestInit) => {
      if (url.includes("/a:") && ++callsToA > 1) return status(503)();
      return g.fetcher(url, init);
    }) as typeof fetch;
    const ai = createGemini("k", ["a", "b"], fetcher);
    await assert.rejects(
      ai("s", [{ role: "user", text: "reservá" }], [tool("reservar_turno", async () => (runs++, { ok: true }))]),
      AiUnavailable,
    );
    assert.equal(runs, 1); // se reservó una sola vez
    assert.equal(g.calls.some((c) => c.model === "b"), false);
  });

  test("herramienta que no existe: se lo dice a la IA en vez de romper", async () => {
    const answers = [reply([callPart("borrar_todo", {})]), reply([{ text: "No puedo" }])];
    const bodies: { contents: { parts: Record<string, unknown>[] }[] }[] = [];
    const fetcher = (async (_u: string, init: RequestInit) => (bodies.push(JSON.parse(String(init.body))), answers.shift()!())) as typeof fetch;
    assert.equal(await createGemini("k", ["a"], fetcher)("s", [{ role: "user", text: "x" }], []), "No puedo");
    assert.match(JSON.stringify(bodies[1].contents.at(-1)), /No existe la herramienta borrar_todo/);
  });
});
