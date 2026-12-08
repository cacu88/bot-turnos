import { AiUnavailable, type Ai } from "./ai.ts";

// Adaptador de Gemini (API de Google, nivel gratis), con fetch y sin librerías.
// Si un modelo está saturado o sin cupo, prueba el siguiente (más liviano).

const API = "https://generativelanguage.googleapis.com/v1beta/models";
export const GEMINI_MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];
const TIMEOUT_MS = 20_000;
// Errores "de Google" que se arreglan probando otro modelo o más tarde.
const RETRY_WITH_NEXT = new Set([429, 500, 503, 504]);

type GeminiResponse = { candidates?: { content?: { parts?: { text?: string }[] } }[] };

export function createGemini(apiKey: string, models = GEMINI_MODELS, fetcher: typeof fetch = fetch): Ai {
  return async (system, history) => {
    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      // Gemini llama "model" a las respuestas de la IA.
      contents: history.map((t) => ({ role: t.role === "bot" ? "model" : "user", parts: [{ text: t.text }] })),
    });

    let lastProblem = "";
    for (const model of models) {
      let res: Response;
      try {
        res = await fetcher(`${API}/${model}:generateContent`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
          body,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch (error) {
        lastProblem = `${model}: sin respuesta (${error instanceof Error ? error.name : error})`;
        continue; // sin red o tardó demasiado: probar el siguiente
      }
      if (RETRY_WITH_NEXT.has(res.status)) {
        lastProblem = `${model}: ${res.status}`;
        continue;
      }
      if (!res.ok) {
        // Clave mala, pedido mal armado...: no se arregla con otro modelo.
        throw new Error(`Gemini ${model} respondió ${res.status}: ${(await res.text()).slice(0, 300)}`);
      }
      const data = (await res.json()) as GeminiResponse;
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
      if (text) return text;
      lastProblem = `${model}: respuesta vacía`;
    }
    throw new AiUnavailable(lastProblem);
  };
}
