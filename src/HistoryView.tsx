import { useMemo, useState, type KeyboardEvent } from "react";
import { Check } from "lucide-react";
import { addDays, formatDate, monthName, weekday } from "./dates";
import { goalText, isMet, progress, progressLabel, valueText } from "./habit";
import { Header } from "./Header";
import { HabitIcon } from "./icons";
import type { Entry, Habit, HabitConfig } from "./types";
import { Chip } from "./ui";
import { useHabits, useHistory } from "./useToday";

const WEEKS = 15;
const WEEKDAYS = ["L", "", "X", "", "V", "", ""];
const LEVELS = ["bg-level-0", "bg-level-1", "bg-level-2", "bg-level-3", "bg-level-4"];

interface Props {
  today: string;
  revision: number;
  /** Hábitos de hoy, con el temporizador al segundo. */
  habits: Habit[];
  onBack: () => void;
}

/** Une los registros con el nombre y el ícono de cada hábito, por día. */
function groupByDay(entries: Entry[], configs: HabitConfig[], today: string, live: Habit[]) {
  const order = new Map(configs.map((config, i) => [config.id, { config, i }]));
  const days = new Map<string, Habit[]>();
  for (const { date, habit, ...entry } of entries) {
    const found = order.get(habit);
    if (!found) continue;
    const { id, name, icon, kind, step } = found.config;
    const current = date === today ? live.find((h) => h.id === id) : undefined;
    const list = days.get(date) ?? [];
    list.push(current ?? { id, name, icon, kind, step, ...entry });
    days.set(date, list);
  }
  for (const list of days.values()) {
    list.sort((a, b) => order.get(a.id)!.i - order.get(b.id)!.i);
  }
  return days;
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

export function HistoryView({ today, revision, habits, onBack }: Props) {
  const start = addDays(today, -weekday(today) - 7 * (WEEKS - 1));
  const entries = useHistory(start, revision);
  const configs = useHabits(revision);
  const [filter, setFilter] = useState<number | null>(null);
  const [pinned, setPinned] = useState(today);
  const [hovered, setHovered] = useState<string | null>(null);

  const allDays = useMemo(
    () => groupByDay(entries ?? [], configs ?? [], today, habits),
    [entries, configs, today, habits],
  );
  const days = useMemo(() => {
    if (filter === null) return allDays;
    const only = new Map<string, Habit[]>();
    for (const [date, list] of allDays) {
      const habit = list.find((h) => h.id === filter);
      if (habit) only.set(date, [habit]);
    }
    return only;
  }, [allDays, filter]);

  // Los inactivos y archivados solo se ofrecen si tienen algo que enseñar.
  const recorded = new Set((entries ?? []).map((e) => e.habit));
  const options = (configs ?? []).filter((c) => recorded.has(c.id));

  return (
    <>
      <Header title="Historial" onBack={onBack} />
      <main className="flex min-h-0 flex-1 flex-col">
        <div
          role="group"
          aria-label="Filtrar por hábito"
          onWheel={(e) => {
            e.currentTarget.scrollLeft += e.deltaY || e.deltaX;
          }}
          className="scrollbar-none flex shrink-0 gap-1.5 overflow-x-auto border-b border-line px-4 py-2.5 [&>*]:shrink-0"
        >
          <Chip selected={filter === null} onClick={() => setFilter(null)}>
            Todos
          </Chip>
          {options.map((option) => (
            <Chip
              key={option.id}
              selected={filter === option.id}
              onClick={() => setFilter(option.id)}
            >
              {option.name}
            </Chip>
          ))}
        </div>
        <Grid
          start={start}
          today={today}
          days={days}
          filtered={filter !== null}
          selected={hovered ?? pinned}
          onHover={setHovered}
          onPin={setPinned}
        />
        <DayDetail date={hovered ?? pinned} habits={days.get(hovered ?? pinned)} />
      </main>
    </>
  );
}

interface GridProps {
  start: string;
  today: string;
  days: Map<string, Habit[]>;
  filtered: boolean;
  selected: string;
  onHover: (date: string | null) => void;
  onPin: (date: string) => void;
}

function Grid({ start, today, days, filtered, selected, onHover, onPin }: GridProps) {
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

function DayDetail({ date, habits }: { date: string; habits: Habit[] | undefined }) {
  return (
    <section aria-label="Detalle del día" className="flex min-h-0 flex-1 flex-col border-t border-line">
      <div className="flex h-9 shrink-0 items-center justify-between px-4">
        <h2 className="label-mono text-muted">{formatDate(date)}</h2>
        {habits && (
          <p className="label-mono tabular-nums">
            {habits.filter(isMet).length}/{habits.length}
          </p>
        )}
      </div>
      {habits ? (
        <ul className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-4 pb-3">
          {habits.map((habit) => (
            <li key={habit.id} className="flex h-6 items-center gap-2 text-xs">
              <span className="text-muted">
                <HabitIcon name={habit.icon} size={14} />
              </span>
              <span className="min-w-0 flex-1 truncate">{habit.name}</span>
              <span className="tabular-nums">
                {valueText(habit)}
                {habit.kind !== "check" && <span className="text-muted"> {goalText(habit)}</span>}
              </span>
              <span className="grid w-3.5 place-items-center text-accent">
                {isMet(habit) && <Check size={14} aria-label="Meta cumplida" />}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-4 text-xs text-muted">Sin registros este día</p>
      )}
    </section>
  );
}
