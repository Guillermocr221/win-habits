import type { Habit, Today } from "./types";

const number = new Intl.NumberFormat("es", { maximumFractionDigits: 2, useGrouping: false });

export function formatNumber(value: number) {
  return number.format(value);
}

function formatClock(seconds: number) {
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** Hábitos de hoy, sumando el tiempo del temporizador que está corriendo. */
export function liveHabits({ habits, timer }: Today, now: number): Habit[] {
  if (!timer) return habits;
  const extra = Math.max(0, now - timer.countedUntil) / 1000;
  return habits.map((h) => (h.id === timer.habitId ? { ...h, value: h.value + extra } : h));
}

export function isMet(habit: Habit) {
  return habit.value >= habit.goal;
}

/** Entre 0 y 1: el anillo no pasa del 100 % aunque se supere la meta. */
export function progress(habit: Habit) {
  return Math.min(1, habit.value / habit.goal);
}

export function valueText(habit: Habit) {
  if (habit.kind === "check") return isMet(habit) ? "Sí" : "No";
  if (habit.kind === "timer") return formatClock(habit.value);
  return formatNumber(habit.value);
}

export function goalText(habit: Habit) {
  if (habit.kind === "check") return "Hoy";
  const goal = habit.kind === "timer" ? habit.goal / 60 : habit.goal;
  return `/ ${formatNumber(goal)} ${habit.unit}`.trimEnd();
}

/** Descripción para lectores de pantalla, por ejemplo "5 de 8 vasos". */
export function progressLabel(habit: Habit) {
  if (habit.kind === "check") return isMet(habit) ? "hecho" : "sin hacer";
  const scale = habit.kind === "timer" ? 60 : 1;
  const value = habit.kind === "timer" ? Math.floor(habit.value / 60) : habit.value;
  return `${formatNumber(value)} de ${formatNumber(habit.goal / scale)} ${habit.unit}`.trimEnd();
}
