import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="flex flex-wrap justify-between gap-2 border-t border-zinc-200 pt-6 text-sm text-zinc-500 dark:border-zinc-800">
      <p>Demo de portfolio · Hecho con Next.js, Gemini, Telegram, WhatsApp, Vercel y Turso.</p>
      <Link href="/privacidad" className="hover:underline">
        Privacidad
      </Link>
    </footer>
  );
}
