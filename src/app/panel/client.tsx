"use client";

import { useActionState } from "react";
import { blockDayAction, cancelAppointment } from "./actions";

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
      <label className="flex flex-col gap-1 text-sm">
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
    </form>
  );
}

// Cancelar un turno: pide confirmación y muestra si se pudo avisar al cliente.
export function CancelForm({ id, label }: { id: number; label: string }) {
  const [state, action, pending] = useActionState(cancelAppointment, undefined);
  if (state?.notice) return <p className="text-sm text-green-700 dark:text-green-400">{state.notice}</p>;
  return (
    <form action={action} className="flex flex-col items-end">
      <input type="hidden" name="id" value={id} />
      <ConfirmButton
        message={`¿Cancelar el turno de ${label}? Se le avisa por Telegram.`}
        className="rounded-lg px-3 py-1 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50 dark:hover:bg-red-950"
        disabled={pending}
      >
        Cancelar
      </ConfirmButton>
      {state?.error && <p className="max-w-48 text-right text-xs text-red-600">{state.error}</p>}
    </form>
  );
}
