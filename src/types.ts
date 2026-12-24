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
  /** Falso hasta que se eligen los hábitos en el primer inicio. */
  onboarded: boolean;
  habits: Habit[];
  timer: TimerSession | null;
}

/** Un hábito de la lista, sin el progreso de hoy. */
export interface HabitConfig {
  id: number;
  name: string;
  icon: string;
  kind: HabitKind;
  unit: string;
  goal: number;
  step: number;
  active: boolean;
  archived: boolean;
}

/** Registro de un día pasado, con la meta y la unidad de entonces. */
export interface Entry {
  date: string;
  habit: number;
  value: number;
  goal: number;
  unit: string;
}

export interface Target {
  goal: number;
  step: number;
  unit: string;
  /** Por cuánto multiplicar lo registrado hoy al cambiar de unidad. */
  factor: number;
}

export type Change =
  | { type: "step"; habit: number; direction: 1 | -1 }
  | { type: "toggle"; habit: number }
  | { type: "setAmount"; habit: number; value: number }
  | { type: "startTimer"; habit: number }
  | { type: "pauseTimer" }
  | { type: "resetTimer"; habit: number }
  | { type: "create"; name: string; icon: string; kind: HabitKind; target: Target }
  | { type: "update"; habit: number; name: string; icon: string; target: Target }
  | { type: "setActive"; habit: number; active: boolean }
  | { type: "setArchived"; habit: number; archived: boolean }
  | { type: "reorder"; habits: number[] }
  | { type: "onboard"; choices: { habit: number; active: boolean; target: Target }[] };
