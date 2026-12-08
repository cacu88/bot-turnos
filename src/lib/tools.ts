import { z } from "zod";
import type { Tool } from "./ai.ts";
import { business } from "./business.ts";
import { propose, type Proposal } from "./proposals.ts";
import { cancel, formatUy, freeSlots, upcomingFor, type Booking } from "./schedule.ts";

// Herramientas de la agenda para la IA. Cada una valida lo que recibe con Zod:
// la IA puede equivocarse o inventar, así que nunca se le cree a ciegas.

const services = business.services.map((s) => s.name);
const date = z.string().describe("Fecha en formato YYYY-MM-DD");

const schemas = {
  consultar_horarios: z.object({ fecha: date, servicio: z.string() }),
  preparar_reserva: z.object({ fecha: date, hora: z.string(), servicio: z.string(), nombre: z.string() }),
};

// Lo que pasó en esta conversación (para avisar al dueño, mostrar la propuesta
// con botones y por si la IA falla después de cancelar: el bot igual responde).
export type Effects = { booked?: Booking; cancelled?: Booking; confirmed?: Booking; proposal?: Proposal };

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
      name: "preparar_reserva",
      description:
        "Le muestra al cliente un resumen del turno con un botón para confirmarlo. NO reserva: el turno se guarda recién cuando el cliente toca el botón. Usala apenas tengas servicio, fecha, hora (de las libres) y nombre.",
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
        const p = schemas.preparar_reserva.safeParse(args);
        if (!p.success) return bad(p.error);
        const { proposal, ...result } = await propose(chatId, { date: p.data.fecha, time: p.data.hora, service: p.data.servicio, name: p.data.nombre }, now);
        if (!proposal) return result;
        effects.proposal = proposal;
        return { ok: true, mostrado: "El cliente ya ve el resumen con el botón ✅ Reservar. Todavía NO está reservado: no digas que lo está." };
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
