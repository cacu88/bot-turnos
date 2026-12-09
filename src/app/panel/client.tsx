"use client";

import { useActionState } from "react";
import { blockDayAction } from "./actions";

// Botón que pide confirmación antes de mandar el formulario (ej: cancelar un turno).
export function ConfirmButton({ message, children, className, disabled }: { message: string; children: React.ReactNode; className?: string; disabled?: boolean }) {
  return (
    <button
      className={className}
      disabled={disabled}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}

export function BlockDayForm({ minDate }: { minDate: string }) {
  const [state, action, pending] = useActionState(blockDayAction, undefined);
  const input = "rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900";
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <label className="flex w-full flex-col gap-1 text-sm sm:w-auto">
        Día
        <input name="date" type="date" required min={minDate} className={input} />
      </label>
      <label className="flex flex-1 flex-col gap-1 text-sm">
        Motivo (opcional)
        <input name="reason" maxLength={80} placeholder="Feriado, vacaciones…" className={input} />
      </label>
      <button disabled={pending} className="rounded-lg bg-zinc-900 px-4 py-2 font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-zinc-900">
        Bloquear
      </button>
      {state?.error && <p className="w-full text-sm text-red-600">{state.error}</p>}
      {state?.notice && <p className="w-full text-sm text-zinc-600 dark:text-zinc-300">{state.notice}</p>}
    </form>
  );
}
