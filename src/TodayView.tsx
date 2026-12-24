import { Carousel } from "./Carousel";
import { HabitControl } from "./controls";
import { goalText, isMet, progress, progressLabel, valueText } from "./habit";
import { HabitIcon } from "./icons";
import { Indicators } from "./Indicators";
import { Ring } from "./Ring";
import type { Habit, TimerSession } from "./types";
import type { Apply } from "./useToday";

interface Props {
  date: string;
  habits: Habit[];
  timer: TimerSession | null;
  /** Hábito a la vista; `null` es el primero. */
  selected: number | null;
  onSelect: (habit: number) => void;
  apply: Apply;
}

export function TodayView({ date, habits, timer, selected, onSelect, apply }: Props) {
  const index = Math.max(
    0,
    habits.findIndex((h) => h.id === selected),
  );
  const select = (i: number) => onSelect(habits[i].id);

  if (habits.length === 0) {
    return <p className="m-auto text-sm text-muted">No hay hábitos activos</p>;
  }

  return (
    <>
      <main className="backdrop min-h-0 flex-1">
        <Carousel
          index={index}
          onIndex={select}
          slides={habits.map((habit) => ({
            // Al cambiar el día se descarta lo que se estuviera escribiendo.
            key: `${date}-${habit.id}`,
            label: habit.name,
            content: <HabitSlide habit={habit} running={timer?.habitId === habit.id} apply={apply} />,
          }))}
        />
      </main>
      <Indicators habits={habits} index={index} onIndex={select} />
    </>
  );
}

/** Tamaño que mantiene el número dentro del anillo. */
function valueSize(value: string) {
  if (value.length > 6) return "text-2xl";
  return value.length > 4 ? "text-4xl" : "text-5xl";
}

function HabitSlide(props: { habit: Habit; running: boolean; apply: Apply }) {
  const { habit, running, apply } = props;
  const value = valueText(habit);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5">
      <h2 className="flex items-center gap-2 text-sm font-medium">
        <HabitIcon name={habit.icon} size={16} />
        {habit.name}
      </h2>
      <div
        role="progressbar"
        aria-label={habit.name}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress(habit) * 100)}
        aria-valuetext={progressLabel(habit)}
      >
        <Ring size={172} stroke={8} progress={progress(habit)}>
          <div className="flex flex-col items-center gap-1">
            <span
              className={`font-semibold tracking-tighter tabular-nums ${valueSize(value)}`}
            >
              {value}
            </span>
            <span className={`label-mono ${isMet(habit) ? "text-accent" : "text-muted"}`}>
              {goalText(habit)}
            </span>
          </div>
        </Ring>
      </div>
      <div className="flex h-10 items-center gap-3">
        <HabitControl habit={habit} running={running} apply={apply} />
      </div>
    </div>
  );
}
