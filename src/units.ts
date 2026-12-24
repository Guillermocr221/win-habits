import { formatNumber } from "./habit";
import type { HabitConfig, Target } from "./types";

/** Unidades que se pueden convertir entre sí, con su equivalencia en la unidad base. */
const FAMILIES: { base: string; approximate?: boolean; units: Record<string, number> }[] = [
  { base: "ml", units: { vasos: 250, litros: 1000, ml: 1, botellas: 500 } },
  { base: "m", approximate: true, units: { pasos: 0.75, km: 1000 } },
];

const COMMON = ["veces", "páginas", "porciones", "vasos", "pasos"];

function familyOf(unit: string) {
  return FAMILIES.find((family) => unit in family.units);
}

export function isConvertible(unit: string) {
  return familyOf(unit) !== undefined;
}

/** Unidades que se ofrecen para un hábito medido en `unit`. */
export function unitOptions(unit: string) {
  const family = familyOf(unit);
  return family ? Object.keys(family.units) : COMMON;
}

/** Por cuánto multiplicar al pasar de una unidad a otra; 1 si no son convertibles. */
export function conversion(from: string, to: string) {
  const units = familyOf(from)?.units;
  return units && to in units ? units[from] / units[to] : 1;
}

/** Meta o incremento en la unidad nueva, redondeados a algo cómodo de leer. */
export function convert(value: number, from: string, to: string) {
  return Math.max(0.01, Number((value * conversion(from, to)).toFixed(2)));
}

/** Equivalencia para mostrar, por ejemplo "1 vaso = 250 ml". */
export function unitHint(unit: string) {
  const family = familyOf(unit);
  if (!family || unit === family.base) return null;
  const singular = unit.replace(/s$/, "");
  const sign = family.approximate ? "≈" : "=";
  return `1 ${singular} ${sign} ${formatNumber(family.units[unit])} ${family.base}`;
}

/** Meta tal como se escribe en pantalla: los temporizadores, en minutos. */
export function displayGoal(habit: Pick<HabitConfig, "kind" | "goal">) {
  return habit.kind === "timer" ? habit.goal / 60 : habit.goal;
}

/** Prepara lo que se guarda a partir de lo que hay en pantalla. */
export function toTarget(
  habit: Pick<HabitConfig, "kind" | "unit">,
  goal: number,
  step: number,
  unit: string,
): Target {
  switch (habit.kind) {
    case "timer":
      return { goal: goal * 60, step: 1, unit: "min", factor: 1 };
    case "check":
      return { goal: 1, step: 1, unit: "", factor: 1 };
    default:
      return { goal, step, unit, factor: conversion(habit.unit, unit) };
  }
}

export function summary(habit: HabitConfig) {
  if (habit.kind === "check") return "Sí / No";
  return `${formatNumber(displayGoal(habit))} ${habit.unit}`.trimEnd();
}
