"use client";

import { useActionState, useState } from "react";
import { login, type FormState } from "../actions";

export function LoginForm() {
  // Al entrar se carga /panel de cero (no la copia que el navegador guardó sin sesión).
  const [state, action, pending] = useActionState(async (prev: FormState, data: FormData) => {
    const result = await login(prev, data);
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a propósito: router.push reusaría la copia vieja
    if (result?.ok) window.location.assign("/panel");
    return result;
  }, undefined);
  const [visible, setVisible] = useState(false);
  const error = state?.error;
  return (
    <form action={action} className="flex flex-col gap-3">
      <label htmlFor="password" className="text-sm font-medium">
        Contraseña
      </label>
      <div className="relative">
        <input
          id="password"
          name="password"
          type={visible ? "text" : "password"}
          required
          autoFocus
          autoComplete="current-password"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "login-error" : undefined}
          className={`w-full rounded-lg border px-3 py-2.5 pr-12 text-base dark:bg-zinc-900 ${error ? "border-red-500 focus:outline-red-500" : "border-zinc-300 dark:border-zinc-700"}`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
        >
          {visible ? "🙈" : "👁"}
        </button>
      </div>
      {error && (
        <p id="login-error" role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      <button disabled={pending || state?.ok} className="mt-1 rounded-lg bg-zinc-900 px-4 py-2.5 font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-zinc-900">
        {pending || state?.ok ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
