// "Confirmado" (verde) o "Sin confirmar" (ámbar). La usan el panel y su vista previa en la landing.
export function StatusBadge({
  confirmed,
  className = "",
}: {
  confirmed: boolean;
  className?: string;
}) {
  const colors = confirmed
    ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
    : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300";
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${colors} ${className}`}
    >
      {confirmed ? "Confirmado" : "Sin confirmar"}
    </span>
  );
}
