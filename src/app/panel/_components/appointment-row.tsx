import { buttonClass } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import type { AgendaItem } from "@/lib/agenda";
import { cancelAppointment, confirmAppointment } from "../actions";
import { ConfirmButton, DemoAware } from "../client";

// Un turno: hora, cliente, estado y servicio. Si todavía no empezó, Confirmar/Cancelar.
// En el demo (demo=true) los formularios no mandan nada: los botones solo avisan.
export function AppointmentRow({
  appointment: a,
  day,
  now,
  demo,
}: {
  appointment: AgendaItem;
  day: string;
  now: number;
  demo: boolean;
}) {
  return (
    <li className="flex items-center gap-3 px-4 py-4">
      <span className="text-lg font-semibold tabular-nums">{a.time}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-medium">{a.customerName}</p>
          <StatusBadge confirmed={a.confirmed} />
        </div>
        <p className="truncate text-sm text-zinc-500">
          {a.service} · $U {a.price.toLocaleString("es-UY")} · {a.channel}
        </p>
      </div>
      {a.startsAt > now && (
        <div className="flex shrink-0 flex-col items-stretch gap-1.5">
          {!a.confirmed && (
            <form action={demo ? undefined : confirmAppointment}>
              <Hidden id={a.id} day={day} />
              <DemoAware
                demo={demo}
                className={buttonClass("dark", "sm", "w-full")}
              >
                Confirmar
              </DemoAware>
            </form>
          )}
          <form action={demo ? undefined : cancelAppointment}>
            <Hidden id={a.id} day={day} />
            <ConfirmButton
              demo={demo}
              message={`¿Cancelar el turno de ${a.customerName} a las ${a.time}? ${CANCEL_NOTICE[a.channel]}`}
              className="w-full rounded-lg border border-zinc-300 px-3 py-1.5 text-sm text-zinc-600 hover:border-red-300 hover:text-red-600 dark:border-zinc-700 dark:text-zinc-300"
            >
              Cancelar
            </ConfirmButton>
          </form>
        </div>
      )}
    </li>
  );
}

// WhatsApp solo deja escribirle a quien escribió en las últimas 24 horas (sin pagar).
const CANCEL_NOTICE = {
  Telegram: "Se le avisa por Telegram.",
  WhatsApp: "Se le intenta avisar por WhatsApp (solo llega si te escribió en las últimas 24 horas).",
};

// Qué turno y a qué día volver después de la acción.
function Hidden({ id, day }: { id: number; day: string }) {
  return (
    <>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="day" value={day} />
    </>
  );
}
