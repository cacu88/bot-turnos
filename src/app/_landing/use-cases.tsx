import { CARD } from "./links";

const USES = [
  "Barberías",
  "Peluquerías",
  "Consultorios",
  "Estética y uñas",
  "Clases particulares",
  "Estudios y talleres",
];

export function UseCases() {
  return (
    <div className={`${CARD} flex flex-col gap-3 p-5 sm:gap-4 sm:p-6`}>
      <h2 className="text-xl font-semibold">
        Sirve para cualquier negocio con agenda
      </h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Servicios, precios, horarios y dirección se cambian en un solo lugar. La
        demo es una barbería.
      </p>
      <ul className="flex flex-wrap gap-2">
        {USES.map((use) => (
          <li
            key={use}
            className="rounded-full border border-zinc-300 px-3 py-1 text-sm dark:border-zinc-700"
          >
            {use}
          </li>
        ))}
      </ul>
    </div>
  );
}
