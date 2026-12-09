"use client";

import { useActionState } from "react";
import { blockDayAction, logout } from "./actions";

// Botón que pide confirmación antes de mandar el formulario (ej: cancelar un turno).
export function ConfirmButton({ message, children, className, demo }: { message: string; children: React.ReactNode; className?: string; demo?: boolean }) {
  return (
    <button
      type={demo ? "button" : "submit"}
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
        else if (demo) alert(DEMO_ALERT);
      }}
    >
      {children}
    </button>
  );
}

const DEMO_ALERT = "Esto es un panel de ejemplo: no se guardan cambios. En el panel real esta acción funciona de verdad.";

// En el demo el botón se ve igual pero solo avisa que es un ejemplo.
export function DemoAware({ demo, children, className }: { demo: boolean; children: React.ReactNode; className?: string }) {
  return (
    <button type={demo ? "button" : "submit"} className={className} onClick={demo ? () => alert(DEMO_ALERT) : undefined}>
      {children}
    </button>
  );
}

export function BlockDayForm({ minDate, demo = false }: { minDate: string; demo?: boolean }) {
  const [state, realAction, pending] = useActionState(blockDayAction, undefined);
  const action = demo ? () => alert(DEMO_ALERT) : realAction;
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

// Sale y carga el login de cero (no queda la agenda en memoria para el botón "atrás").
export function LogoutButton() {
  return (
    <button
      onClick={async () => {
        await logout();
        window.location.replace("/panel/login");
      }}
      className="text-sm text-zinc-500 hover:underline"
    >
      Salir
    </button>
  );
}
