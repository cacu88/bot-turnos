// Estilos de botón del sitio, para no repetir las mismas clases en cada archivo.
// Sirve igual para <button>, <a> y <Link>.
const VARIANTS = {
  primary: "bg-sky-600 text-white hover:bg-sky-500", // acción principal (Telegram)
  outline:
    "border border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900",
  inverse:
    "bg-white text-zinc-900 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-white dark:hover:bg-zinc-700", // sobre fondo oscuro
  dark: "bg-zinc-900 text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200",
};

const SIZES = {
  sm: "rounded-lg px-3 py-1.5 text-sm",
  form: "rounded-lg px-4 py-2", // misma altura que los campos de un formulario
  md: "rounded-lg px-4 py-2.5",
  lg: "rounded-xl px-5 py-3",
};

export type ButtonVariant = keyof typeof VARIANTS;
export type ButtonSize = keyof typeof SIZES;

export function buttonClass(
  variant: ButtonVariant = "dark",
  size: ButtonSize = "md",
  extra = "",
): string {
  return `${SIZES[size]} font-semibold ${VARIANTS[variant]} ${extra}`.trim();
}
