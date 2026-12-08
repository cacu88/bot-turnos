import { z } from "zod";
import type { Tool } from "./ai.ts";
import { business } from "./business.ts";
import { book, cancel, formatUy, freeSlots, upcomingFor, type Booking } from "./schedule.ts";

// Herramientas de la agenda para la IA. Cada una valida lo que recibe con Zod:
// la IA puede equivocarse o inventar, así que nunca se le cree a ciegas.

const services = business.services.map((s) => s.name);
const date = z.string().describe("Fecha en formato YYYY-MM-DD");

const schemas = {
  consultar_horarios: z.object({ fecha: date, servicio: z.string() }),
  reservar_turno: z.object({ fecha: date, hora: z.string(), servicio: z.string(), nombre: z.string() }),
};

// Lo que pasó en esta conversación (para avisar al dueño y por si la IA falla
// después de reservar: el bot igual confirma).
export type Effects = { booked?: Booking; cancelled?: Booking; confirmed?: Booking };

export function bookingTools(chatId: string, effects: Effects, now = Date.now()): Tool[] {
  const bad = (error: z.ZodError) => ({ ok: false, error: `Datos inválidos: ${error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}` });
  return [
    {
      name: "consultar_horarios",
      description: "Devuelve los horarios libres para un servicio en una fecha. Usala SIEMPRE antes de ofrecer horarios.",
      parameters: {
        type: "object",
        properties: { fecha: { type: "string", description: "YYYY-MM-DD" }, servicio: { type: "string", enum: services } },
        required: ["fecha", "servicio"],
      },
      async run(args) {
        const p = schemas.consultar_horarios.safeParse(args);
        return p.success ? freeSlots(p.data.fecha, p.data.servicio, now) : bad(p.error);
      },
    },
    {
      name: "reservar_turno",
      description: "Reserva el turno. Usala solo cuando el cliente confirmó servicio, fecha, hora y nombre.",
      parameters: {
        type: "object",
        properties: {
          fecha: { type: "string", description: "YYYY-MM-DD" },
          hora: { type: "string", description: "HH:MM, uno de los horarios libres" },
          servicio: { type: "string", enum: services },
          nombre: { type: "string", description: "Nombre del cliente" },
        },
        required: ["fecha", "hora", "servicio", "nombre"],
      },
      async run(args) {
        const p = schemas.reservar_turno.safeParse(args);
        if (!p.success) return bad(p.error);
        const { booking, ...result } = await book(chatId, { date: p.data.fecha, time: p.data.hora, service: p.data.servicio, name: p.data.nombre }, now);
        if (booking) effects.booked = booking;
        return result;
      },
    },
    {
      name: "ver_mi_turno",
      description: "Muestra el turno reservado de este cliente, si tiene.",
      parameters: { type: "object", properties: {}, required: [] },
      async run() {
        const list = await upcomingFor(chatId, now);
        return { ok: true, turnos: list.map((b) => `${b.service} el ${formatUy(b.startsAt).long} a las ${formatUy(b.startsAt).time}`) };
      },
    },
    {
      name: "cancelar_turno",
      description: "Cancela el próximo turno de este cliente. Usala solo si el cliente confirmó que quiere cancelar.",
      parameters: { type: "object", properties: {}, required: [] },
      async run() {
        const { booking, ...result } = await cancel(chatId, now);
        if (booking) effects.cancelled = booking;
        return result;
      },
    },
  ];
}
