import { useEffect, useRef, useState } from "react";
import { Check, Minus, Pause, Play, Plus, RotateCcw } from "lucide-react";
import { formatNumber, isMet } from "./habit";
import type { Habit } from "./types";
import { IconButton, outline, parseNumber, primary } from "./ui";
import type { Apply } from "./useToday";

interface Props {
  habit: Habit;
  running: boolean;
  apply: Apply;
  /** Botones pequeños y sin texto, para la vista mini. */
  compact?: boolean;
}

const small = "size-8! px-0!";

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

function Counter({ habit, apply, compact }: Props) {
  const step = (direction: 1 | -1) => void apply({ type: "step", habit: habit.id, direction });
  const amount = `${formatNumber(habit.step)} ${habit.unit}`.trimEnd();
  return (
    <>
      <IconButton
        label={`Restar ${amount}`}
        className={`${outline} ${compact ? small : "w-10 px-0!"}`}
        disabled={habit.value <= 0}
        onClick={() => step(-1)}
      >
        <Minus size={compact ? 15 : 18} aria-hidden />
      </IconButton>
      <IconButton
        label={`Sumar ${amount}`}
        className={`${primary} ${compact ? small : habit.step === 1 ? "w-10 px-0!" : "gap-1! px-4! tabular-nums"}`}
        onClick={() => step(1)}
      >
        <Plus size={compact ? 15 : 18} aria-hidden />
        {!compact && habit.step !== 1 && formatNumber(habit.step)}
      </IconButton>
    </>
  );
}

function Timer({ habit, running, apply, compact }: Props) {
  const toggle = () =>
    void apply(running ? { type: "pauseTimer" } : { type: "startTimer", habit: habit.id });
  if (compact) {
    return (
      <IconButton
        label={running ? "Pausar" : "Iniciar"}
        className={`${primary} ${small}`}
        onClick={toggle}
      >
        {running ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
      </IconButton>
    );
  }
  return (
    <>
      <IconButton
        label="Reiniciar"
        className={`${outline} w-10 px-0!`}
        disabled={habit.value <= 0}
        onClick={() => void apply({ type: "resetTimer", habit: habit.id })}
      >
        <RotateCcw size={16} aria-hidden />
      </IconButton>
      <button type="button" className={`${primary} w-30`} onClick={toggle}>
        {running ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
        {running ? "Pausar" : "Iniciar"}
      </button>
    </>
  );
}

function Toggle({ habit, apply, compact }: Props) {
  const done = isMet(habit);
  const toggle = () => void apply({ type: "toggle", habit: habit.id });
  if (compact) {
    return (
      <IconButton
        label="Hecho"
        aria-pressed={done}
        className={`${done ? outline : primary} ${small}`}
        onClick={toggle}
      >
        <Check size={15} className={done ? "text-accent" : ""} aria-hidden />
      </IconButton>
    );
  }
  return (
    <button
      type="button"
      aria-pressed={done}
      className={done ? outline : primary}
      onClick={toggle}
    >
      {done && <Check size={16} className="text-accent" aria-hidden />}
      {done ? "Hecho" : "Marcar como hecho"}
    </button>
  );
}

/** Campo que reemplaza el total del día. Guarda al dejar de escribir, sin esperar a Enter. */
function Amount({ habit, apply, compact }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const pending = useRef<number | undefined>(undefined);

  useEffect(() => () => clearTimeout(pending.current), []);

  const save = (text: string) => {
    clearTimeout(pending.current);
    const value = parseNumber(text);
    if (value !== null && value !== habit.value) {
      void apply({ type: "setAmount", habit: habit.id, value });
    }
  };

  return (
    <div
      className={`flex items-center gap-2 rounded-full border border-line transition-colors focus-within:border-ink ${compact ? "h-8 px-3" : "h-10 px-4"}`}
    >
      <input
        type="text"
        inputMode="decimal"
        maxLength={9}
        aria-label={`Total de hoy en ${habit.unit || habit.name}`}
        className={`${compact ? "w-12 text-xs" : "w-20 text-sm"} bg-transparent text-right tabular-nums outline-none placeholder:text-muted`}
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
      {!compact && <span className="label-mono text-muted">{habit.unit}</span>}
    </div>
  );
}
