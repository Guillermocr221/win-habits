import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { ActivityGrid, gridStart } from "./ActivityGrid";
import { formatDate } from "./dates";
import { goalText, isMet, valueText } from "./habit";
import { Header } from "./Header";
import { HabitIcon } from "./icons";
import type { Entry, Habit, HabitConfig } from "./types";
import { Chip } from "./ui";
import { useHabits, useHistory } from "./useToday";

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

export function HistoryView({ today, revision, habits, onBack }: Props) {
  const start = gridStart(today);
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
        <ActivityGrid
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
