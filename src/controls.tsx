import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Minus, Pause, Play, Plus, RotateCcw } from "lucide-react";
import { formatNumber, isMet } from "./habit";
import type { Habit } from "./types";
import type { Run } from "./useToday";

const primary =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full bg-white px-5 text-sm font-medium text-black transition-opacity hover:opacity-85 active:opacity-70";
const outline =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full border border-line px-5 text-sm font-medium text-ink transition-colors hover:border-muted active:bg-line disabled:opacity-40 disabled:hover:border-line";

interface Props {
  habit: Habit;
  running: boolean;
  run: Run;
}

export function HabitControl(props: Props) {
  switch (props.habit.kind) {
    case "counter":
      return <Counter {...props} />;
    case "timer":
      return <Timer {...props} />;
    case "check":
      return <Toggle {...props} />;
    case "amount":
      return <Amount {...props} />;
  }
}

function IconButton(props: {
  label: string;
  className: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const { label, className, children, ...rest } = props;
  return (
    <button type="button" aria-label={label} title={label} className={`${className} w-10 px-0!`} {...rest}>
      {children}
    </button>
  );
}

function Counter({ habit, run }: Props) {
  const step = (direction: number) => run("step_counter", { habit: habit.id, direction });
  const amount = `${formatNumber(habit.step)} ${habit.unit}`.trimEnd();
  return (
    <>
      <IconButton
        label={`Restar ${amount}`}
        className={outline}
        disabled={habit.value <= 0}
        onClick={() => step(-1)}
      >
        <Minus size={18} aria-hidden />
      </IconButton>
      <IconButton label={`Sumar ${amount}`} className={primary} onClick={() => step(1)}>
        <Plus size={18} aria-hidden />
      </IconButton>
    </>
  );
}

function Timer({ habit, running, run }: Props) {
  return (
    <>
      <IconButton
        label="Reiniciar"
        className={outline}
        disabled={habit.value <= 0}
        onClick={() => run("reset_timer", { habit: habit.id })}
      >
        <RotateCcw size={16} aria-hidden />
      </IconButton>
      {running ? (
        <button type="button" className={`${primary} w-30`} onClick={() => run("pause_timer")}>
          <Pause size={16} aria-hidden /> Pausar
        </button>
      ) : (
        <button
          type="button"
          className={`${primary} w-30`}
          onClick={() => run("start_timer", { habit: habit.id })}
        >
          <Play size={16} aria-hidden /> Iniciar
        </button>
      )}
    </>
  );
}

function Toggle({ habit, run }: Props) {
  const done = isMet(habit);
  return (
    <button
      type="button"
      aria-pressed={done}
      className={done ? outline : primary}
      onClick={() => run("toggle_check", { habit: habit.id })}
    >
      {done && <Check size={16} className="text-accent" aria-hidden />}
      {done ? "Hecho" : "Marcar como hecho"}
    </button>
  );
}

function parseAmount(text: string) {
  const clean = text.trim().replace(",", ".");
  const value = Number(clean);
  return clean !== "" && Number.isFinite(value) && value >= 0 ? value : null;
}

/** Campo que reemplaza el total del día. Guarda al dejar de escribir, sin esperar a Enter. */
function Amount({ habit, run }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const pending = useRef<number | undefined>(undefined);

  useEffect(() => () => clearTimeout(pending.current), []);

  const save = (text: string) => {
    clearTimeout(pending.current);
    const value = parseAmount(text);
    if (value !== null && value !== habit.value) run("set_amount", { habit: habit.id, value });
  };

  return (
    <div className="flex h-10 items-center gap-2 rounded-full border border-line px-4 transition-colors focus-within:border-muted">
      <input
        type="text"
        inputMode="decimal"
        maxLength={9}
        aria-label={`Total de hoy en ${habit.unit || habit.name}`}
        className="w-20 bg-transparent text-right text-sm tabular-nums outline-none placeholder:text-muted"
        placeholder="0"
        value={draft ?? (habit.value > 0 ? formatNumber(habit.value) : "")}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const text = e.target.value;
          if (!/^\d*[.,]?\d*$/.test(text)) return;
          setDraft(text);
          clearTimeout(pending.current);
          pending.current = window.setTimeout(() => save(text), 500);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={() => {
          if (draft !== null) save(draft);
          setDraft(null);
        }}
      />
      <span className="label-mono text-muted">{habit.unit}</span>
    </div>
  );
}
