// Lo que el bot necesita de una IA, sin importar cuál sea (Gemini, Claude...).
// Para cambiar de proveedor se escribe otro adaptador con esta misma forma.

export type Turn = { role: "user" | "bot"; text: string };

// Recibe las instrucciones y la conversación (la última es el mensaje nuevo)
// y devuelve la respuesta.
export type Ai = (system: string, history: Turn[]) => Promise<string>;

// La IA no respondió (saturada, sin cupo, sin red): el bot pide que prueben más tarde.
export class AiUnavailable extends Error {}
