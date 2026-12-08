"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { blockDay, cancelByOwner, unblockDay } from "@/lib/agenda";
import { createSession, panelPassword, passwordMatches, SESSION_COOKIE, SESSION_DAYS } from "@/lib/panel-auth";
import { sendMessage } from "@/lib/telegram";
import { requireOwner } from "./session";

export type FormState = { error?: string } | undefined;

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const password = panelPassword();
  if (!password) return { error: "El panel está apagado: falta PANEL_PASSWORD (mínimo 12 caracteres)." };
  if (!passwordMatches(String(formData.get("password") ?? ""), password)) {
    await new Promise((r) => setTimeout(r, 1000)); // frena a quien prueba contraseñas en serie
    return { error: "Contraseña incorrecta." };
  }
  (await cookies()).set(SESSION_COOKIE, createSession(password), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/panel",
    maxAge: SESSION_DAYS * 24 * 3600,
  });
  redirect("/panel");
}

export async function logout(): Promise<void> {
  (await cookies()).delete({ name: SESSION_COOKIE, path: "/panel" });
  redirect("/panel/login");
}

export type CancelState = { notice?: string; error?: string } | undefined;

export async function cancelAppointment(_prev: CancelState, formData: FormData): Promise<CancelState> {
  await requireOwner();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) return { error: "Turno inválido." };
  const result = await cancelByOwner(id, sendMessage);
  refresh();
  if (!result.ok) return { error: "Ese turno ya estaba cancelado." };
  return result.notified ? { notice: "Cancelado. Se le avisó al cliente." } : { error: "Cancelado, pero no se le pudo avisar al cliente: avisale vos." };
}

export async function blockDayAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireOwner();
  const result = await blockDay(String(formData.get("date") ?? ""), String(formData.get("reason") ?? ""));
  if (!result.ok) return { error: result.error };
  refresh();
}

export async function unblockDayAction(formData: FormData): Promise<void> {
  await requireOwner();
  await unblockDay(String(formData.get("date") ?? ""));
  refresh();
}
