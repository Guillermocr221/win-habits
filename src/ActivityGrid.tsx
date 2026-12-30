import type { KeyboardEvent } from "react";
import { addDays, formatDate, monthName, weekday } from "./dates";
import { isMet, progress, progressLabel } from "./habit";
import type { Habit } from "./types";

const WEEKS = 15;
const WEEKDAYS = ["L", "", "X", "", "V", "", ""];
const LEVELS = ["bg-level-0", "bg-level-1", "bg-level-2", "bg-level-3", "bg-level-4"];

/** Lunes de la primera semana que se muestra. */
export function gridStart(today: string) {
  return addDays(today, -weekday(today) - 7 * (WEEKS - 1));
}

/** De 0 a 1: metas cumplidas ese día o, con un solo hábito, avance hacia su meta. */
function dayRatio(habits: Habit[], filtered: boolean) {
  if (filtered) return progress(habits[0]);
  return habits.filter(isMet).length / habits.length;
}

/** 0 sin avance, 4 completo y tres tramos iguales entre medias. */
function level(ratio: number) {
  if (ratio <= 0) return 0;
  return ratio >= 1 ? 4 : Math.min(3, Math.floor(ratio * 3) + 1);
}

function dayLabel(date: string, habits: Habit[] | undefined, filtered: boolean) {
  if (!habits) return `${formatDate(date)}: sin registros`;
  if (filtered) return `${formatDate(date)}: ${progressLabel(habits[0])}`;
  return `${formatDate(date)}: ${habits.filter(isMet).length} de ${habits.length} metas`;
}

interface Props {
  start: string;
  today: string;
  days: Map<string, Habit[]>;
  filtered: boolean;
  selected: string;
  onHover: (date: string | null) => void;
  onPin: (date: string) => void;
}

/** Cuadrícula con la actividad de las últimas semanas. */
export function ActivityGrid({ start, today, days, filtered, selected, onHover, onPin }: Props) {
  const weeks = Array.from({ length: WEEKS }, (_, week) => addDays(start, week * 7));

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key];
    const from = (e.target as HTMLElement).dataset.date;
    if (!step || !from) return;
    e.preventDefault();
    const next = addDays(from, step);
    if (next < start || next > today) return;
    onPin(next);
    e.currentTarget.querySelector<HTMLElement>(`[data-date="${next}"]`)?.focus();
  };

  return (
    <section aria-label="Actividad de las últimas semanas" className="shrink-0 px-4 pt-3 pb-3">
      <div className="flex pl-5" aria-hidden>
        {weeks.map((week, i) => (
          <span key={week} className="h-4 w-[19px] overflow-visible font-mono text-[10px] whitespace-nowrap text-muted">
            {monthLabel(weeks, i)}
          </span>
        ))}
      </div>
      <div className="flex" onKeyDown={onKeyDown} onPointerLeave={() => onHover(null)}>
        <div className="flex w-5 flex-col" aria-hidden>
          {WEEKDAYS.map((name, i) => (
            <span key={i} className="flex h-[19px] items-center font-mono text-[10px] text-muted">
              {name}
            </span>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={week} className="flex flex-col">
            {WEEKDAYS.map((_, i) => {
              const date = addDays(week, i);
              if (date > today) return null;
              const habits = days.get(date);
              const fill = habits
                ? LEVELS[level(dayRatio(habits, filtered))]
                : "border border-line";
              return (
                // El área sensible incluye la separación entre celdas.
                <button
                  key={date}
                  type="button"
                  data-date={date}
                  tabIndex={date === selected ? 0 : -1}
                  aria-label={dayLabel(date, habits, filtered)}
                  aria-pressed={date === selected}
                  onPointerEnter={() => onHover(date)}
                  onFocus={() => onPin(date)}
                  onClick={() => onPin(date)}
                  className="grid size-[19px] place-items-center outline-none"
                >
                  <span
                    className={`size-4 rounded-sm transition-colors ${fill} ${date === selected ? "outline-[1.5px] outline-ink" : ""}`}
                  />
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-end gap-1 font-mono text-[10px] text-muted">
        <span className="mr-1">Menos</span>
        {LEVELS.map((fill) => (
          <span key={fill} className={`size-2.5 rounded-xs ${fill}`} />
        ))}
        <span className="ml-1">Más</span>
      </div>
    </section>
  );
}

/** Nombre del mes en la primera semana de cada mes, sin que se pisen. */
function monthLabel(weeks: string[], i: number) {
  const name = monthName(weeks[i]);
  if (i > 0) return monthName(weeks[i - 1]) === name ? "" : name;
  const crowded = monthName(weeks[1]) !== name;
  return crowded ? "" : name;
}
