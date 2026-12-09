import { ButtonLink } from "@/components/ui/button-link";
import { business } from "@/lib/business";
import { ChatMockup } from "./chat-mockup";
import { FactStrip } from "./fact-strip";

export function Hero({ telegram }: { telegram?: string }) {
  return (
    <section className="flex flex-col gap-10">
      <div className="grid items-center gap-10 lg:grid-cols-12">
        <div className="flex flex-col gap-6 lg:col-span-6">
          <p className="w-fit rounded-full bg-sky-50 px-3 py-1 text-sm font-medium text-sky-700 dark:bg-sky-950 dark:text-sky-300">
            Asistente de turnos con IA
          </p>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">
            Tus clientes reservan solos, las 24 horas.
          </h1>
          <p className="text-lg text-zinc-600 sm:text-xl dark:text-zinc-300">
            Un bot que contesta consultas, ofrece horarios libres y agenda
            turnos por WhatsApp y Telegram. Vos solo mirás la agenda.
          </p>
          <div className="flex flex-wrap gap-3">
            {telegram && (
              <ButtonLink href={telegram} variant="primary">
                Probalo en Telegram →
              </ButtonLink>
            )}
            <ButtonLink href="/panel/demo" variant="outline">
              Ver panel de ejemplo
            </ButtonLink>
          </div>
          {/* El número de prueba de Meta solo responde a 5 teléfonos registrados: no se publica. */}
          <p className="text-sm text-zinc-500">
            La demo abierta es por Telegram. Por WhatsApp funciona igual (API
            oficial de Meta), pero su número de prueba solo atiende teléfonos
            registrados.
          </p>
        </div>

        <div className="flex flex-col items-center gap-3 lg:col-span-6">
          <ChatMockup />
          <p className="text-center text-xs text-zinc-500">
            Demo con un negocio ficticio ({business.name}): los turnos no son
            reales.
          </p>
        </div>
      </div>

      <FactStrip />
    </section>
  );
}
