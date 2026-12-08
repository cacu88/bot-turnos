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
    });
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
