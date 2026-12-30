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
  /** Los recordatorios están silenciados por hoy. */
  muted: boolean;
  habits: Habit[];
  timer: TimerSession | null;
}

/** Horas en minutos desde la medianoche local. */
export type Reminder =
  | { mode: "interval"; every: number; start: number; end: number }
  | { mode: "fixed"; at: number };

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
  reminder: Reminder | null;
}

/** Registro de un día pasado, con la meta y la unidad de entonces. */
export interface Entry {
  date: string;
  habit: number;
  value: number;
  goal: number;
  unit: string;
}

export interface Period {
  met: number;
  /** Menos que el periodo si el hábito es más nuevo. */
  days: number;
}

export interface Stats {
  streak: number;
  best: number;
  week: Period;
  month: Period;
}

export interface Target {
  goal: number;
  step: number;
  unit: string;
  /** Por cuánto multiplicar lo registrado hoy al cambiar de unidad. */
  factor: number;
}

interface HabitFields {
  name: string;
  icon: string;
  target: Target;
  reminder: Reminder | null;
}

export type Change =
  | { type: "step"; habit: number; direction: 1 | -1 }
  | { type: "toggle"; habit: number }
  | { type: "setAmount"; habit: number; value: number }
  | { type: "startTimer"; habit: number }
  | { type: "pauseTimer" }
  | { type: "resetTimer"; habit: number }
  | ({ type: "create"; kind: HabitKind } & HabitFields)
  | ({ type: "update"; habit: number } & HabitFields)
  | { type: "setActive"; habit: number; active: boolean }
  | { type: "setArchived"; habit: number; archived: boolean }
  | { type: "reorder"; habits: number[] }
  | { type: "setMuted"; muted: boolean }
  | { type: "onboard"; choices: { habit: number; active: boolean; target: Target }[] };
