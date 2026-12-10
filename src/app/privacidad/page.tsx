import type { Metadata } from "next";
import Link from "next/link";
import { REPO_URL } from "../_landing/links";

export const metadata: Metadata = { title: "Política de privacidad · Turnos con IA" };

// Página que piden Meta (WhatsApp) y Telegram para publicar el bot. Contenido fijo.
const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: "Qué es esto",
    body: [
      "Turnos con IA es una demo de portfolio: un asistente que toma turnos para una barbería inventada por Telegram y WhatsApp. No es un negocio real y los turnos no se atienden.",
      "No escribas datos sensibles (salud, documentos, contraseñas, datos de tarjetas).",
    ],
  },
  {
    title: "Qué datos se guardan",
    body: [
      "El identificador del chat (en WhatsApp, tu número de teléfono; en Telegram, un número interno), tu primer nombre tal como aparece en tu perfil, los mensajes que le escribís al bot y sus respuestas, y los turnos que reservás.",
    ],
  },
  {
    title: "Para qué se usan",
    body: [
      "Solo para responderte y manejar los turnos (reservar, recordar, cancelar). No se venden ni se comparten con fines publicitarios.",
      "Para entender los mensajes se usa Gemini (Google) en su nivel gratuito: Google puede usar esos textos para mejorar sus servicios. Los datos se guardan en Turso y la página corre en Vercel. Los mensajes viajan por Telegram o WhatsApp (Meta), con sus propias políticas.",
    ],
  },
  {
    title: "Cuánto tiempo se guardan",
    body: [
      "Las conversaciones se borran solas a los 30 días.",
      "Los turnos (con tu nombre, el servicio, el horario y el identificador del chat) quedan como historial de la agenda de la demo hasta que pidas borrarlos.",
    ],
  },
  {
    title: "Cómo pedir que se borren tus datos",
    body: [
      "Abrí un pedido en el repositorio del proyecto (enlace abajo) indicando el canal y el día en que escribiste, sin publicar tu número: te pedimos el dato por privado y borramos todo lo asociado a tu chat, incluidos los turnos.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-6 py-12">
      <div className="flex flex-col gap-2">
        <Link href="/" className="text-sm text-zinc-500 hover:underline">
          ← Volver al sitio
        </Link>
        <h1 className="text-3xl font-semibold">Política de privacidad</h1>
        <p className="text-sm text-zinc-500">Última actualización: diciembre de 2026.</p>
      </div>
      {SECTIONS.map((s) => (
        <section key={s.title} className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{s.title}</h2>
          {s.body.map((p) => (
            <p key={p} className="leading-relaxed text-zinc-700 dark:text-zinc-300">
              {p}
            </p>
          ))}
        </section>
      ))}
      <p className="text-sm text-zinc-500">
        Contacto:{" "}
        <a href={`${REPO_URL}/issues`} className="font-medium text-zinc-900 underline dark:text-white">
          pedidos en GitHub
        </a>
        .
      </p>
    </main>
  );
}
