import { createHash, createHmac, timingSafeEqual } from "node:crypto";

// Login del panel del dueño: una sola contraseña (PANEL_PASSWORD en Vercel).
// Al entrar se guarda una cookie FIRMADA con la fecha de vencimiento: nadie puede
// fabricarla sin conocer la contraseña. Cambiar la contraseña cierra todas las sesiones.

export const SESSION_COOKIE = "panel_session";
export const SESSION_DAYS = 7;
const MIN_PASSWORD = 12; // contraseña corta = panel apagado (se adivinaría fácil)

export function panelPassword(env = process.env.PANEL_PASSWORD): string | null {
  return env && env.length >= MIN_PASSWORD ? env : null;
}

// Compara sin filtrar por el tiempo cuántos caracteres coinciden.
export function passwordMatches(input: string, password: string): boolean {
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(password).digest();
  return timingSafeEqual(a, b);
}

function signature(expires: number, password: string): string {
  return createHmac("sha256", password).update(`panel:${expires}`).digest("hex");
}

export function createSession(password: string, now = Date.now()): string {
  const expires = now + SESSION_DAYS * 24 * 3_600_000;
  return `${expires}.${signature(expires, password)}`;
}

export function isValidSession(token: string | undefined, password: string | null, now = Date.now()): boolean {
  if (!token || !password) return false;
  const match = /^(\d{13})\.([0-9a-f]{64})$/.exec(token);
  if (!match) return false;
  const expires = Number(match[1]);
  if (expires <= now) return false;
  return timingSafeEqual(Buffer.from(match[2], "hex"), Buffer.from(signature(expires, password), "hex"));
}
