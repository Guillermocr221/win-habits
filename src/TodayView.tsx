import { useState } from "react";
import { Carousel } from "./Carousel";
import { HabitControl } from "./controls";
import { goalText, isMet, progress, progressLabel, valueText } from "./habit";
import { HabitIcon } from "./icons";
import { Indicators } from "./Indicators";
import { Ring } from "./Ring";
import type { Habit, TimerSession } from "./types";
import type { Run } from "./useToday";

interface Props {
  date: string;
  habits: Habit[];
  timer: TimerSession | null;
  run: Run;
}

export function TodayView({ date, habits, timer, run }: Props) {
  const [selected, setSelected] = useState(0);
  const index = Math.min(selected, habits.length - 1);

  if (habits.length === 0) {
    return <p className="m-auto text-sm text-muted">No hay hábitos activos</p>;
  }

  return (
    <>
      <main className="backdrop min-h-0 flex-1">
        <Carousel
          index={index}
          onIndex={setSelected}
          slides={habits.map((habit) => ({
            // Al cambiar el día se descarta lo que se estuviera escribiendo.
            key: `${date}-${habit.id}`,
            label: habit.name,
            content: <HabitSlide habit={habit} running={timer?.habitId === habit.id} run={run} />,
          }))}
        />
      </main>
      <Indicators habits={habits} index={index} onIndex={setSelected} />
    </>
  );
}

/** Tamaño que mantiene el número dentro del anillo. */
function valueSize(value: string) {
  if (value.length > 6) return "text-2xl";
  return value.length > 4 ? "text-4xl" : "text-5xl";
}

function HabitSlide({ habit, running, run }: { habit: Habit; running: boolean; run: Run }) {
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
        <HabitControl habit={habit} running={running} run={run} />
      </div>
    </div>
  );
}
