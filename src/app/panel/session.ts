import { cookies } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { isValidSession, panelPassword, SESSION_COOKIE } from "@/lib/panel-auth";

// ¿El que pide la página es el dueño? Se revisa en cada página y en cada acción
// (no alcanza con esconder botones: las acciones se pueden llamar directo).
export async function isOwner(): Promise<boolean> {
  await connection(); // se decide en cada visita (la sesión vence con la hora)
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return isValidSession(token, panelPassword());
}

export async function requireOwner(): Promise<void> {
  if (!(await isOwner())) redirect("/panel/login");
}
