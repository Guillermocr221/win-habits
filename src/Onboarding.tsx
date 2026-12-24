import { useState } from "react";
import { Check } from "lucide-react";
import { formatNumber } from "./habit";
import { Header } from "./Header";
import { HabitIcon } from "./icons";
import type { HabitConfig } from "./types";
import { NumberInput, parseNumber, primary } from "./ui";
import { UnitField } from "./UnitField";
import { conversion, convert, displayGoal, isConvertible, toTarget } from "./units";
import { useHabits, type Apply } from "./useToday";

interface Draft {
  habit: HabitConfig;
  active: boolean;
  goal: string;
  step: number;
  unit: string;
}

/** Primer inicio: elegir hábitos de la lista y ajustar sus metas. */
export function Onboarding({ apply }: { apply: Apply }) {
  // La lista solo se lee una vez, para no perder lo que se esté eligiendo.
  const habits = useHabits(0);
  if (!habits) return <Header title="Bienvenida" />;
  return <Choices habits={habits.filter((h) => !h.archived)} apply={apply} />;
}

function Choices({ habits, apply }: { habits: HabitConfig[]; apply: Apply }) {
  const [drafts, setDrafts] = useState<Draft[]>(() =>
    habits.map((habit) => ({
      habit,
      active: habit.active,
      goal: formatNumber(displayGoal(habit)),
      step: habit.step,
      unit: habit.unit,
    })),
  );
  const chosen = drafts.filter((d) => d.active);
  const valid = chosen.length > 0 && chosen.every((d) => parseNumber(d.goal));

  const change = (id: number, patch: Partial<Draft>) =>
    setDrafts((list) => list.map((d) => (d.habit.id === id ? { ...d, ...patch } : d)));

  const changeUnit = (draft: Draft, unit: string) => {
    if (conversion(draft.unit, unit) === 1) return;
    const goal = parseNumber(draft.goal);
    change(draft.habit.id, {
      unit,
      goal: goal ? formatNumber(convert(goal, draft.unit, unit)) : draft.goal,
      step: convert(draft.step, draft.unit, unit),
    });
  };

  const finish = () =>
    apply({
      type: "onboard",
      choices: drafts.map(({ habit, active, goal, step, unit }) => ({
        habit: habit.id,
        active,
        // Una meta a medio escribir en un hábito sin elegir no debe bloquear.
        target: toTarget(habit, parseNumber(goal) || displayGoal(habit), step, unit),
      })),
    });

  return (
    <>
      <Header title="Elige tus hábitos" />
      <main className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        <ul>
          {drafts.map((draft) => {
            const { habit, active } = draft;
            return (
              <li key={habit.id} className="border-b border-line">
                <div className="flex h-12 items-center gap-3 px-4">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={active}
                    onClick={() => change(habit.id, { active: !active })}
                    className={`flex h-full min-w-0 flex-1 items-center gap-3 text-left text-sm font-medium transition-colors ${active ? "text-ink" : "text-muted hover:text-ink"}`}
                  >
                    <span
                      className={`grid size-4 shrink-0 place-items-center rounded-sm border ${active ? "border-white bg-white text-black" : "border-muted"}`}
                    >
                      {active && <Check size={12} strokeWidth={3} aria-hidden />}
                    </span>
                    <HabitIcon name={habit.icon} size={18} />
                    <span className="truncate">{habit.name}</span>
                  </button>
                  {active && habit.kind !== "check" && (
                    <>
                      <NumberInput
                        label={`Meta de ${habit.name}`}
                        value={draft.goal}
                        onChange={(goal) => change(habit.id, { goal })}
                        className="h-8! w-16! text-right"
                      />
                      <span className="label-mono w-13 shrink-0 truncate text-muted">{draft.unit}</span>
                    </>
                  )}
                </div>
                {active && isConvertible(habit.unit) && (
                  <div className="pr-4 pb-3 pl-11">
                    <UnitField
                      base={habit.unit}
                      unit={draft.unit}
                      onUnit={(unit) => changeUnit(draft, unit)}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </main>
      <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-line p-3 pl-4">
        <p className="text-xs text-muted">Podrás cambiarlo cuando quieras.</p>
        <button type="button" className={primary} disabled={!valid} onClick={() => void finish()}>
          Comenzar
        </button>
      </footer>
    </>
  );
}
