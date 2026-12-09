import type { Metadata } from "next";
import Link from "next/link";
import { business } from "@/lib/business";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Panel del dueño · Entrar", robots: { index: false } };

export default function LoginPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
      <div className="flex w-full max-w-sm flex-col gap-6 rounded-2xl border border-zinc-200 p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium text-zinc-500">Panel del dueño</p>
          <h1 className="text-2xl font-semibold">✂️ {business.name}</h1>
          <p className="text-sm text-zinc-500">Ingresá para ver tu agenda.</p>
        </div>
        <LoginForm />
      </div>
      <p className="text-sm text-zinc-500">
        ¿Querés ver cómo es?{" "}
        <Link href="/panel/demo" className="font-medium text-zinc-900 underline dark:text-white">
          Ver panel de ejemplo
        </Link>
      </p>
      <Link href="/" className="text-sm text-zinc-500 hover:underline">
        ← Volver al sitio
      </Link>
    </main>
  );
}
