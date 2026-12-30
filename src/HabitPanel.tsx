import { useMemo, useState } from "react";
import { ActivityGrid, gridStart } from "./ActivityGrid";
import { addDays, formatShortDate } from "./dates";
import { goalText, isMet, valueText } from "./habit";
import { Header } from "./Header";
import type { Habit, Period } from "./types";
import { useHistory, useStats } from "./useToday";

const BARS = 14;
/** Tope de las barras, en veces la meta: un día excepcional no aplasta el resto. */
const MAX_RATIO = 2;

interface Props {
  habit: Habit;
  today: string;
  revision: number;
}

/** Historial del hábito a la vista, junto a la vista de hoy en el tamaño grande. */
export function HabitPanel({ habit, today, revision }: Props) {
  const start = gridStart(today);
  const entries = useHistory(start, revision);
  const stats = useStats(habit.id, revision, isMet(habit));
  const [pinned, setPinned] = useState(today);
  const [hovered, setHovered] = useState<string | null>(null);

  const days = useMemo(() => {
    const days = new Map<string, Habit[]>();
    for (const { date, habit: id, ...entry } of entries ?? []) {
      if (id === habit.id) days.set(date, [date === today ? habit : { ...habit, ...entry }]);
    }
    return days;
  }, [entries, habit, today]);

  const selected = hovered ?? pinned;
  const shown = days.get(selected)?.[0];

  return (
    <section aria-label={`Historial de ${habit.name}`} className="flex min-w-0 flex-1 flex-col border-l border-line">
      <Header title={habit.name} />
      <dl className="grid shrink-0 grid-cols-4 border-b border-line px-4 py-2.5">
        <Stat label="Racha" value={stats?.streak} note={plural(stats?.streak)} />
        <Stat label="Mejor" value={stats?.best} note={plural(stats?.best)} />
        <PeriodStat label="7 días" period={stats?.week} />
        <PeriodStat label="30 días" period={stats?.month} />
      </dl>
      <div className="shrink-0 border-b border-line px-4 pt-2.5 pb-2">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="label-mono shrink-0 text-muted">Últimos {BARS} días</h2>
          <p className="truncate text-xs tabular-nums">
            <span className="text-muted">{formatShortDate(selected)} · </span>
            {shown ? (
              <>
                {valueText(shown)}
                {shown.kind !== "check" && <span className="text-muted"> {goalText(shown)}</span>}
              </>
            ) : (
              <span className="text-muted">sin registro</span>
            )}
          </p>
        </div>
        <Bars today={today} days={days} selected={selected} onHover={setHovered} onPin={setPinned} />
      </div>
      <ActivityGrid
        start={start}
        today={today}
        days={days}
        filtered
        selected={selected}
        onHover={setHovered}
        onPin={setPinned}
      />
    </section>
  );
}

const plural = (days = 0) => (days === 1 ? "día" : "días");

function Stat({ label, value, note }: { label: string; value?: number | string; note: string }) {
  return (
    <div>
      <dt className="label-mono text-[10px]! text-muted">{label}</dt>
      <dd className="mt-0.5 text-lg leading-6 font-semibold tracking-tight tabular-nums">
        {value ?? "–"}
        <span className="ml-1 text-[11px] font-normal tracking-normal text-muted">{note}</span>
      </dd>
    </div>
  );
}

function PeriodStat({ label, period }: { label: string; period?: Period }) {
  const percent = period?.days ? `${Math.round((period.met / period.days) * 100)} %` : "";
  return <Stat label={label} value={period && `${period.met}/${period.days}`} note={percent} />;
}

interface BarsProps {
  today: string;
  days: Map<string, Habit[]>;
  selected: string;
  onHover: (date: string | null) => void;
  onPin: (date: string) => void;
}

/** Avance de cada día respecto a su meta, que es la línea horizontal. */
function Bars({ today, days, selected, onHover, onPin }: BarsProps) {
  const bars = Array.from({ length: BARS }, (_, i) => {
    const date = addDays(today, i - BARS + 1);
    const habit = days.get(date)?.[0];
    return { date, habit, ratio: habit ? Math.min(MAX_RATIO, habit.value / habit.goal) : 0 };
  });
  const top = Math.max(1.15, ...bars.map((bar) => bar.ratio));
  return (
    // Los mismos días se recorren con el teclado en la cuadrícula.
    <div className="relative mt-2 flex h-24" aria-hidden onPointerLeave={() => onHover(null)}>
      {bars.map(({ date, habit, ratio }) => (
        <div
          key={date}
          data-bar={date}
          onPointerEnter={() => onHover(date)}
          onClick={() => onPin(date)}
          className="flex flex-1 items-end justify-center"
        >
          <span
            style={{ height: `${Math.max(3, (ratio / top) * 100)}%` }}
            className={`w-3.5 rounded-t-sm ${ratio === 0 ? "bg-level-0" : habit && isMet(habit) ? "bg-accent" : "bg-level-2"} ${date === selected ? "outline-[1.5px] outline-ink" : ""}`}
          />
        </div>
      ))}
      <span
        style={{ bottom: `${100 / top}%` }}
        className="pointer-events-none absolute inset-x-0 border-t border-dashed border-muted/60"
      />
    </div>
  );
}
