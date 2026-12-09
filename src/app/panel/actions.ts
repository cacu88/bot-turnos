"use server";

import { refresh } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { blockDay, cancelByOwner, confirmByOwner, isValidDate, unblockDay } from "@/lib/agenda";
import { clientIp, createSession, LOCK_MINUTES, loginLocked, panelPassword, passwordMatches, recordLoginFailure, SESSION_COOKIE, SESSION_DAYS } from "@/lib/panel-auth";
import { sendMessage } from "@/lib/telegram";
import { requireOwner } from "./session";

export type FormState = { error?: string; notice?: string; ok?: boolean } | undefined;

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const password = panelPassword();
  if (!password) return { error: "El panel está apagado: falta PANEL_PASSWORD (mínimo 12 caracteres)." };
  const ip = clientIp(await headers());
  if (await loginLocked(ip)) return { error: `Demasiados intentos fallidos. Probá de nuevo en ${LOCK_MINUTES} minutos.` };
  if (!passwordMatches(String(formData.get("password") ?? ""), password)) {
    await recordLoginFailure(ip);
    await new Promise((r) => setTimeout(r, 1000)); // además, cada intento fallido tarda
    return { error: "Contraseña incorrecta." };
  }
  (await cookies()).set(SESSION_COOKIE, createSession(password), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/panel",
    maxAge: SESSION_DAYS * 24 * 3600,
  });
  // Sin redirect(): el navegador pudo guardar "/panel → login" antes de entrar y lo
  // reusaría. El formulario carga /panel de cero (ver login-form.tsx).
  return { ok: true };
}

// Igual que el login: el botón carga la página de cero, así no queda la agenda en memoria.
export async function logout(): Promise<void> {
  (await cookies()).delete({ name: SESSION_COOKIE, path: "/panel" });
}

// Después de cancelar se vuelve al mismo día con un código (no texto libre en la URL):
// así el resultado se ve aunque el turno ya no esté en la lista.
export async function cancelAppointment(formData: FormData): Promise<void> {
  await requireOwner();
  const id = Number(formData.get("id"));
  const day = String(formData.get("day") ?? "");
  const result = Number.isInteger(id) && id > 0 ? await cancelByOwner(id, sendMessage) : { ok: false, notified: false };
  const code = !result.ok ? "no-cancelado" : result.notified ? "cancelado" : "sin-aviso";
  redirect(`/panel?${new URLSearchParams({ ...(isValidDate(day) && { dia: day }), aviso: code })}`);
}

export async function confirmAppointment(formData: FormData): Promise<void> {
  await requireOwner();
  const id = Number(formData.get("id"));
  const day = String(formData.get("day") ?? "");
  const ok = Number.isInteger(id) && id > 0 && (await confirmByOwner(id));
  redirect(`/panel?${new URLSearchParams({ ...(isValidDate(day) && { dia: day }), aviso: ok ? "confirmado" : "no-confirmado" })}`);
}

export async function blockDayAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireOwner();
  const result = await blockDay(String(formData.get("date") ?? ""), String(formData.get("reason") ?? ""));
  if (!result.ok) return { error: result.error };
  refresh();
  if (result.existing) return { notice: `Bloqueado. Ojo: ese día ya hay ${result.existing} turno${result.existing === 1 ? "" : "s"} reservado${result.existing === 1 ? "" : "s"}: cancelalos si no vas a atender.` };
  return { notice: "Bloqueado." };
}

export async function unblockDayAction(formData: FormData): Promise<void> {
  await requireOwner();
  await unblockDay(String(formData.get("date") ?? ""));
  refresh();
}
