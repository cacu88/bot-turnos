// Lo que el bot necesita de una IA, sin importar cuál sea (Gemini, Claude...).
// Para cambiar de proveedor se escribe otro adaptador con esta misma forma.

export type Turn = { role: "user" | "bot"; text: string };

// Una herramienta que la IA puede pedir usar (ej: "reservar_turno").
// `parameters` es un JSON Schema simple; `run` valida los datos por su cuenta.
export type Tool = {
  name: string;
  description: string;
  parameters: { type: "object"; properties: Record<string, unknown>; required: string[] };
  run: (args: unknown) => Promise<Record<string, unknown>>;
};

// Recibe las instrucciones, la conversación (la última es el mensaje nuevo)
// y las herramientas disponibles, y devuelve la respuesta final en texto.
export type Ai = (system: string, history: Turn[], tools?: Tool[]) => Promise<string>;

// La IA no respondió (saturada, sin cupo, sin red): el bot pide que prueben más tarde.
export class AiUnavailable extends Error {}
