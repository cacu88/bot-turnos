// Avisos arriba de la agenda: el resultado de la última acción y si el día está bloqueado.
export function DayNotices({
  notice,
  blockedToday,
  hasAppointments,
}: {
  notice?: { text: string; ok: boolean };
  blockedToday: { reason: string | null } | undefined | null;
  hasAppointments: boolean;
}) {
  return (
    <>
      {notice && (
        <p
          role="status"
          className={`rounded-lg px-3 py-2 text-sm ${notice.ok ? "bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-200" : "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200"}`}
        >
          {notice.text}
        </p>
      )}
      {blockedToday && (
        <p className="rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          🚫 Día bloqueado
          {blockedToday.reason ? `: ${blockedToday.reason}` : ""}.
          {hasAppointments &&
            " Hay turnos reservados igual: cancelalos si no vas a atender."}
        </p>
      )}
    </>
  );
}
