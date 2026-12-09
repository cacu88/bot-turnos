import { addDays, dayCard, isClosedWeekday, type AgendaItem, type DayCard } from "./agenda.ts";
import { business } from "./business.ts";
import { uyTime } from "./schedule.ts";

// Datos INVENTADOS para el panel de ejemplo (/panel/demo): no tocan la base.
// Una plantilla fija por día abierto (hoy, el siguiente abierto, etc.), así
// el demo siempre se ve igual de completo y nunca queda viejo.

type Slot = [time: string, name: string, service: number, confirmed: boolean];
const channelFor = (i: number) => (i % 3 === 1 ? "Telegram" : "WhatsApp"); // mezcla de los dos canales

const DAYS: Slot[][] = [
  [["10:00", "Martín", 0, true], ["11:00", "Lucía", 2, true], ["12:30", "Santiago", 1, false], ["15:00", "Camila", 0, true], ["17:30", "Joaquín", 1, false]],
  [["10:30", "Valentina", 0, false], ["11:30", "Diego", 1, true], ["14:00", "Florencia", 0, false], ["16:00", "Nicolás", 2, false], ["17:00", "Agustina", 0, true], ["18:00", "Mateo", 1, false]],
  [["10:00", "Sofía", 0, false], ["13:00", "Bruno", 1, false], ["16:30", "Julieta", 2, true]],
  [["11:00", "Tomás", 1, false], ["12:00", "Emilia", 0, false], ["15:30", "Facundo", 0, false], ["18:00", "Renata", 2, false]],
  [["10:00", "Lautaro", 1, false], ["11:00", "Paula", 0, false]],
];

// El demo se muestra como si fueran las 9:30 de hoy: así siempre hay turnos por delante y botones.
export const demoNow = (today: string) => uyTime(today, "09:30")!;

// Días abiertos desde hoy, sin contar el día bloqueado de ejemplo.
function openDays(today: string): string[] {
  const days: string[] = [];
  const blocked = demoBlockedDays(today)[0].date;
  for (let i = 0; days.length < DAYS.length && i < 14; i++) {
    const date = addDays(today, i)!;
    if (!isClosedWeekday(date) && date !== blocked) days.push(date);
  }
  return days;
}

export function demoAgenda(date: string, today: string): AgendaItem[] {
  const index = openDays(today).indexOf(date);
  if (index === -1) return [];
  return DAYS[index].map(([time, customerName, s, confirmed], i) => {
    const service = business.services[s];
    return {
      id: -(index * 100 + i + 1), // negativo: nunca coincide con un turno real
      service: service.name,
      startsAt: uyTime(date, time)!,
      customerName,
      time,
      confirmed,
      price: service.price,
      channel: channelFor(i),
    };
  });
}

export function demoWeek(today: string): DayCard[] {
  return Array.from({ length: 7 }, (_, i) => addDays(today, i)!).map((date) => dayCard(date, demoAgenda(date, today).length, false));
}

// Un día de vacaciones de ejemplo, pasada la semana que se ve (por eso demoWeek no marca bloqueados).
export function demoBlockedDays(today: string) {
  let date = addDays(today, 10)!;
  while (isClosedWeekday(date)) date = addDays(date, 1)!;
  return [{ date, reason: "Vacaciones", createdAt: 0 }];
}
