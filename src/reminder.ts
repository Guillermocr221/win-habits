import type { Reminder } from "./types";

/** Minutos desde medianoche a "09:00". */
export function toTime(minutes: number) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** "09:00" a minutos desde medianoche, o `null` si está incompleta. */
export function parseTime(text: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function isValid(reminder: Reminder) {
  return reminder.mode === "fixed" || (reminder.every >= 15 && reminder.start < reminder.end);
}

/** Resumen de los avisos de un día, por ejemplo "7 avisos: 09:00, 11:00 … 21:00". */
export function describe(reminder: Reminder) {
  if (reminder.mode === "fixed") return `Un aviso al día, a las ${toTime(reminder.at)}`;
  if (reminder.every < 15) return "El intervalo mínimo es de 15 minutos";
  if (reminder.start >= reminder.end) return "La hora final debe ser posterior a la inicial";
  const times: string[] = [];
  for (let t = reminder.start; t <= reminder.end; t += reminder.every) times.push(toTime(t));
  if (times.length === 1) return `Un aviso al día, a las ${times[0]}`;
  const list =
    times.length > 4 ? `${times[0]}, ${times[1]} … ${times[times.length - 1]}` : times.join(", ");
  return `${times.length} avisos: ${list}`;
}
