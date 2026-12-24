export type HabitKind = "counter" | "timer" | "check" | "amount";

export interface Habit {
  id: number;
  name: string;
  icon: string;
  kind: HabitKind;
  unit: string;
  step: number;
  /** En segundos si es un temporizador. */
  value: number;
  /** En segundos si es un temporizador. */
  goal: number;
}

export interface TimerSession {
  habitId: number;
  /** Instante (ms UTC) hasta el que `value` ya incluye el tiempo. */
  countedUntil: number;
}

export interface Today {
  revision: number;
  date: string;
  habits: Habit[];
  timer: TimerSession | null;
}
