import { AiUnavailable, type Ai } from "./ai.ts";

// Adaptador de Gemini (API de Google, nivel gratis), con fetch y sin librerías.
// - Si un modelo está saturado o sin cupo, prueba el siguiente (más liviano).
// - Herramientas: Gemini pide usar una (functionCall), la ejecutamos y le
//   devolvemos el resultado (functionResponse), hasta que responde con texto.

const API = "https://generativelanguage.googleapis.com/v1beta/models";
// Primero el liviano: en el nivel gratis 3.8-flash da solo 20 pedidos por día (y cada
// mensaje puede usar varios), flash-lite da 500. Verificado en AI Studio 2026-12-11.
export const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];
// Nivel de razonamiento por modelo ("minimal" no lo acepta 3.8-flash: da 400).
const THINKING: Record<string, string> = { "gemini-3.5-flash-lite": "minimal" };
const DEFAULT_THINKING = "low";
const TIMEOUT_MS = 20_000;
const MAX_TOOL_ROUNDS = 5; // por si la IA se queda dando vueltas
// Errores "de Google" que se arreglan probando otro modelo o más tarde.
const RETRY_WITH_NEXT = new Set([429, 500, 503, 504]);

type Part = {
  text?: string;
  functionCall?: { name: string; args?: unknown; id?: string };
  functionResponse?: { name: string; id?: string; response: Record<string, unknown> };
  thoughtSignature?: string;
};
type Content = { role: "user" | "model"; parts: Part[] };
type GeminiResponse = { candidates?: { content?: Content }[] };

// Para cortar el intento con este modelo y pasar al siguiente.
class TryNextModel extends Error {}

export function createGemini(apiKey: string, models = GEMINI_MODELS, fetcher: typeof fetch = fetch): Ai {
  async function generate(model: string, payload: object): Promise<Content | null> {
    let res: Response;
    try {
      res = await fetcher(`${API}/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      throw new TryNextModel(`${model}: sin respuesta (${error instanceof Error ? error.name : error})`);
    }
    if (RETRY_WITH_NEXT.has(res.status)) throw new TryNextModel(`${model}: ${res.status}`);
    if (!res.ok) {
      // Clave mala, pedido mal armado...: no se arregla con otro modelo.
      throw new Error(`Gemini ${model} respondió ${res.status}: ${(await res.text()).slice(0, 300)}`);
    }
    const data = (await res.json()) as GeminiResponse;
    return data.candidates?.[0]?.content ?? null;
  }

  return async (system, history, tools = []) => {
    const declarations = tools.map(({ name, description, parameters }) => ({ name, description, parameters }));
    const base = {
      systemInstruction: { parts: [{ text: system }] },
      ...(declarations.length ? { tools: [{ functionDeclarations: declarations }] } : {}),
    };

    let lastProblem = "";
    for (const model of models) {
      // Gemini llama "model" a las respuestas de la IA.
      const contents: Content[] = history.map((t) => ({ role: t.role === "bot" ? "model" : "user", parts: [{ text: t.text }] }));
      let usedTools = false;
      try {
        for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
          const content = await generate(model, { ...base, contents, generationConfig: { thinkingConfig: { thinkingLevel: THINKING[model] ?? DEFAULT_THINKING } } });
          const calls = content?.parts.filter((p) => p.functionCall) ?? [];
          if (calls.length === 0 || round === MAX_TOOL_ROUNDS) {
            const text = content?.parts.map((p) => p.text ?? "").join("").trim();
            if (text) return text;
            throw new TryNextModel(`${model}: respuesta vacía`);
          }
          // Se devuelve la respuesta tal cual (con su "firma") y después los resultados, en el mismo orden.
          contents.push(content!);
          usedTools = true;
          const responses: Part[] = [];
          for (const { functionCall: call } of calls) {
            const tool = tools.find((t) => t.name === call!.name);
            const result = tool ? await tool.run(call!.args ?? {}) : { ok: false, error: `No existe la herramienta ${call!.name}` };
            responses.push({ functionResponse: { name: call!.name, id: call!.id, response: result } });
          }
          contents.push({ role: "user", parts: responses });
        }
      } catch (error) {
        if (!(error instanceof TryNextModel)) throw error;
        lastProblem = error.message;
        // Si ya se usaron herramientas (ej: ya se reservó), no se empieza de cero con otro modelo.
        if (usedTools) break;
      }
    }
    throw new AiUnavailable(lastProblem);
  };
}
