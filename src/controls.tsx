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

function Counter({ habit, apply }: Props) {
  const step = (direction: 1 | -1) => void apply({ type: "step", habit: habit.id, direction });
  const amount = `${formatNumber(habit.step)} ${habit.unit}`.trimEnd();
  return (
    <>
      <IconButton
        label={`Restar ${amount}`}
        className={`${outline} w-10 px-0!`}
        disabled={habit.value <= 0}
        onClick={() => step(-1)}
      >
        <Minus size={18} aria-hidden />
      </IconButton>
      <IconButton
        label={`Sumar ${amount}`}
        className={`${primary} ${habit.step === 1 ? "w-10 px-0!" : "gap-1! px-4! tabular-nums"}`}
        onClick={() => step(1)}
      >
        <Plus size={18} aria-hidden />
        {habit.step !== 1 && formatNumber(habit.step)}
      </IconButton>
    </>
  );
}

function Timer({ habit, running, apply }: Props) {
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
      {running ? (
        <button type="button" className={`${primary} w-30`} onClick={() => void apply({ type: "pauseTimer" })}>
          <Pause size={16} aria-hidden /> Pausar
        </button>
      ) : (
        <button
          type="button"
          className={`${primary} w-30`}
          onClick={() => void apply({ type: "startTimer", habit: habit.id })}
        >
          <Play size={16} aria-hidden /> Iniciar
        </button>
      )}
    </>
  );
}

function Toggle({ habit, apply }: Props) {
  const done = isMet(habit);
  return (
    <button
      type="button"
      aria-pressed={done}
      className={done ? outline : primary}
      onClick={() => void apply({ type: "toggle", habit: habit.id })}
    >
      {done && <Check size={16} className="text-accent" aria-hidden />}
      {done ? "Hecho" : "Marcar como hecho"}
    </button>
  );
}

/** Campo que reemplaza el total del día. Guarda al dejar de escribir, sin esperar a Enter. */
function Amount({ habit, apply }: Props) {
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
