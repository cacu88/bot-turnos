import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Panel del dueño · Entrar", robots: { index: false } };

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-full w-full max-w-sm flex-col justify-center gap-6 p-8">
      <h1 className="text-2xl font-semibold">🔒 Panel del dueño</h1>
      <LoginForm />
    </main>
  );
}
