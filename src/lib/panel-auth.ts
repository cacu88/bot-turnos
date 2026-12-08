import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { db } from "../db/index.ts";
import { loginFailures } from "../db/schema.ts";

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

// Freno a quien prueba contraseñas: pasados MAX_FAILURES fallos en la ventana, el login
// se traba un rato para ESA IP (se guarda en la base: vale aunque Vercel corra varias copias).
// Por IP y no global: así un desconocido no le puede trabar el panel al dueño.
export const MAX_FAILURES = 10;
export const LOCK_MINUTES = 15;

// La IP no se guarda: solo un hash (alcanza para comparar, y no es un dato personal a la vista).
export function ipHash(ip: string): string {
  return createHash("sha256").update(`panel-login:${ip}`).digest("hex").slice(0, 32);
}

// En Vercel, la IP real del visitante viene primera en x-forwarded-for (la pone Vercel).
export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "desconocida";
}

export async function loginLocked(ip: string, now = Date.now()): Promise<boolean> {
  const recent = await db
    .select({ id: loginFailures.id })
    .from(loginFailures)
    .where(and(eq(loginFailures.ipHash, ipHash(ip)), gt(loginFailures.at, now - LOCK_MINUTES * 60_000)));
  return recent.length >= MAX_FAILURES;
}

export async function recordLoginFailure(ip: string, now = Date.now()): Promise<void> {
  await db.insert(loginFailures).values({ at: now, ipHash: ipHash(ip) });
  await db.delete(loginFailures).where(lt(loginFailures.at, now - 24 * 3_600_000)); // no acumula basura
}
