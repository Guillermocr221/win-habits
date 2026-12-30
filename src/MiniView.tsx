import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Maximize2 } from "lucide-react";
import { HabitControl } from "./controls";
import { goalText, isMet, progress, progressLabel, valueText } from "./habit";
import { HabitIcon } from "./icons";
import { Ring } from "./Ring";
import { setView, startDrag, useSettings } from "./settings";
import type { Habit, TimerSession } from "./types";
import { ghost, IconButton } from "./ui";
import { useHabitNavigation } from "./useHabitNavigation";
import type { Apply } from "./useToday";

/** Barra que se arrastra desde cualquier punto que no sea un control. */
export function MiniBar({ children }: { children?: ReactNode }) {
  const locked = useSettings()?.positionLocked;
  return (
    <div
      onPointerDown={(e) => {
        if (e.button === 0 && !(e.target as Element).closest("button, input")) startDrag();
      }}
      className={`flex h-full items-center ${locked ? "" : "cursor-move"}`}
    >
      {children}
      <IconButton
        label="Ampliar"
        className={`${ghost} mr-1 ml-auto h-full w-7`}
        onClick={() => setView("normal")}
      >
        <Maximize2 size={13} strokeWidth={1.5} aria-hidden />
      </IconButton>
    </div>
  );
}

interface Props {
  habits: Habit[];
  timer: TimerSession | null;
  index: number;
  onIndex: (index: number) => void;
  apply: Apply;
}

/** Un hábito a la vez, en una sola línea. */
export function MiniView({ habits, timer, index, onIndex, apply }: Props) {
  const { go, onWheel } = useHabitNavigation(index, habits.length, onIndex);
  const habit = habits[index];
  if (!habit) {
    return (
      <MiniBar>
        <p className="pl-4 text-sm text-muted">No hay hábitos activos</p>
      </MiniBar>
    );
  }
  return (
    <div className="h-full" onWheel={onWheel}>
      <MiniBar>
        <IconButton
          label="Hábito anterior"
          className={`${ghost} h-full w-7`}
          disabled={index === 0}
          onClick={() => go(index - 1)}
        >
          <ChevronLeft size={16} strokeWidth={1.5} aria-hidden />
        </IconButton>
        <div
          role="progressbar"
          aria-label={habit.name}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress(habit) * 100)}
          aria-valuetext={progressLabel(habit)}
        >
          {/* La clave evita que el anillo se anime de un hábito a otro. */}
          <Ring key={habit.id} size={44} stroke={3} progress={progress(habit)}>
            <HabitIcon name={habit.icon} size={18} />
          </Ring>
        </div>
        <div className="mx-2.5 min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium">{habit.name}</p>
          <p className="truncate text-xs tabular-nums">
            {habit.kind !== "check" && `${valueText(habit)} `}
            <span className={isMet(habit) ? "text-accent" : "text-muted"}>
              {habit.kind !== "check" ? goalText(habit) : isMet(habit) ? "Hecho hoy" : "Pendiente hoy"}
            </span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <HabitControl
            key={habit.id}
            habit={habit}
            running={timer?.habitId === habit.id}
            apply={apply}
            compact
          />
        </div>
        <IconButton
          label="Hábito siguiente"
          className={`${ghost} h-full w-7`}
          disabled={index === habits.length - 1}
          onClick={() => go(index + 1)}
        >
          <ChevronRight size={16} strokeWidth={1.5} aria-hidden />
        </IconButton>
      </MiniBar>
    </div>
  );
}
