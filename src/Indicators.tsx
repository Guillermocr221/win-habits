import { useEffect, useRef } from "react";
import { HabitIcon } from "./icons";
import { progress, progressLabel } from "./habit";
import { Ring } from "./Ring";
import type { Habit } from "./types";

interface Props {
  habits: Habit[];
  index: number;
  onIndex: (index: number) => void;
}

export function Indicators({ habits, index, onIndex }: Props) {
  const row = useRef<HTMLDivElement>(null);

  useEffect(() => {
    row.current?.children[index]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [index]);

  return (
    <nav aria-label="Todos los hábitos" className="shrink-0 border-t border-line">
      <div
        ref={row}
        onWheel={(e) => {
          e.currentTarget.scrollLeft += e.deltaY || e.deltaX;
        }}
        className="scrollbar-none flex gap-1 overflow-x-auto px-3 py-3"
      >
        {habits.map((habit, i) => (
          <button
            key={habit.id}
            type="button"
            title={habit.name}
            aria-label={`${habit.name}: ${progressLabel(habit)}`}
            aria-current={i === index}
            onClick={() => onIndex(i)}
            className={`shrink-0 scroll-mx-3 rounded-full p-1 transition-colors first:ml-auto last:mr-auto ${i === index ? "bg-line text-ink" : "text-muted hover:text-ink"}`}
          >
            <Ring size={34} stroke={2} progress={progress(habit)}>
              <HabitIcon name={habit.icon} size={15} />
            </Ring>
          </button>
        ))}
      </div>
    </nav>
  );
}
