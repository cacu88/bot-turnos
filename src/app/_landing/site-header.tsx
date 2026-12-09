import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { REPO_URL } from "./links";

const NAV_LINK =
  "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white";

export function SiteHeader({ telegram }: { telegram?: string }) {
  return (
    <header className="sticky top-0 z-10 border-b border-zinc-200/70 bg-white/80 backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-950/80">
      <nav className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-6">
        <Link href="/" className="font-semibold">
          ✂️ Turnos con IA
        </Link>
        <div className="flex items-center gap-5 text-sm">
          <Link href="/panel/demo" className={`hidden sm:block ${NAV_LINK}`}>
            Panel de ejemplo
          </Link>
          <a href={REPO_URL} className={`hidden sm:block ${NAV_LINK}`}>
            GitHub
          </a>
          <Link href="/panel" className={NAV_LINK}>
            Acceso dueño
          </Link>
          {telegram && (
            <a href={telegram} className={buttonClass("primary", "sm")}>
              Probar el bot
            </a>
          )}
        </div>
      </nav>
    </header>
  );
}
