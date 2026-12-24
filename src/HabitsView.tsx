import { useEffect, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Bell, BellOff, GripVertical, Plus } from "lucide-react";
import { HabitForm } from "./HabitForm";
import { Header } from "./Header";
import { HabitIcon } from "./icons";
import type { HabitConfig } from "./types";
import { ghost, IconButton, Switch } from "./ui";
import { summary } from "./units";
import { useHabits, type Apply } from "./useToday";

const ROW = 52;

interface Props {
  revision: number;
  muted: boolean;
  apply: Apply;
  onBack: () => void;
}

export function HabitsView({ revision, muted, apply, onBack }: Props) {
  const habits = useHabits(revision);
  const [editing, setEditing] = useState<HabitConfig | "new" | null>(null);

  if (editing) {
    return (
      <HabitForm
        habit={editing === "new" ? null : editing}
        apply={apply}
        onClose={() => setEditing(null)}
      />
    );
  }

  const current = habits?.filter((h) => !h.archived) ?? [];
  const archived = habits?.filter((h) => h.archived) ?? [];

  return (
    <>
      <Header title="Mis hábitos" onBack={onBack}>
        {current.some((h) => h.reminder) && (
          <button
            type="button"
            aria-pressed={muted}
            aria-label="Silenciar avisos por hoy"
            title={muted ? "Avisos silenciados por hoy" : "Silenciar avisos por hoy"}
            className={`${ghost} size-8 ${muted ? "text-ink!" : ""}`}
            onClick={() => void apply({ type: "setMuted", muted: !muted })}
          >
            {muted ? (
              <BellOff size={16} strokeWidth={1.5} aria-hidden />
            ) : (
              <Bell size={16} strokeWidth={1.5} aria-hidden />
            )}
          </button>
        )}
        <IconButton label="Crear hábito" className={`${ghost} size-8`} onClick={() => setEditing("new")}>
          <Plus size={18} strokeWidth={1.5} aria-hidden />
        </IconButton>
      </Header>
      <main className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        <SortableList habits={current} apply={apply} onEdit={setEditing} />
        {habits && current.length === 0 && (
          <p className="px-4 py-6 text-center text-sm text-muted">Crea un hábito para empezar</p>
        )}
        {archived.length > 0 && (
          <section aria-label="Archivados">
            <h2 className="label-mono px-4 pt-5 pb-2 text-muted">Archivados</h2>
            <ul>
              {archived.map((habit) => (
                <li key={habit.id} className="flex h-11 items-center gap-3 border-t border-line px-4 text-muted">
                  <HabitIcon name={habit.icon} size={16} />
                  <span className="min-w-0 flex-1 truncate text-sm">{habit.name}</span>
                  <button
                    type="button"
                    className="text-xs text-ink underline-offset-4 hover:underline"
                    onClick={() => void apply({ type: "setArchived", habit: habit.id, archived: false })}
                  >
                    Restaurar
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}

function move<T>(list: T[], from: number, to: number) {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** Lista que se ordena arrastrando el asa, o con ↑ y ↓ cuando el asa tiene el foco. */
function SortableList(props: {
  habits: HabitConfig[];
  apply: Apply;
  onEdit: (habit: HabitConfig) => void;
}) {
  const { apply, onEdit } = props;
  const [habits, setHabits] = useState(props.habits);
  const [drag, setDrag] = useState<{ from: number; startY: number; dy: number } | null>(null);

  useEffect(() => setHabits(props.habits), [props.habits]);

  const clamp = (i: number) => Math.max(0, Math.min(habits.length - 1, i));
  const target = drag ? clamp(drag.from + Math.round(drag.dy / ROW)) : 0;

  const commit = (from: number, to: number) => {
    if (from === to) return;
    const next = move(habits, from, to);
    setHabits(next);
    void apply({ type: "reorder", habits: next.map((h) => h.id) });
  };

  const onKeyDown = (e: KeyboardEvent, i: number) => {
    const to = e.key === "ArrowUp" ? i - 1 : e.key === "ArrowDown" ? i + 1 : i;
    if (to === i) return;
    e.preventDefault();
    commit(i, clamp(to));
  };

  const onPointerDown = (e: PointerEvent, from: number) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ from, startY: e.clientY, dy: 0 });
  };

  /** Desplazamiento de cada fila mientras se arrastra otra por encima. */
  const shift = (i: number) => {
    if (!drag) return 0;
    if (i === drag.from) return drag.dy;
    if (i > drag.from && i <= target) return -ROW;
    if (i < drag.from && i >= target) return ROW;
    return 0;
  };

  return (
    <ul>
      {habits.map((habit, i) => (
        <li
          key={habit.id}
          style={{ height: ROW, transform: `translateY(${shift(i)}px)` }}
          className={`flex items-center border-b border-line bg-bg pr-4 ${drag?.from === i ? "relative z-10 border-t border-t-line" : drag ? "transition-transform duration-150" : ""}`}
        >
          <button
            type="button"
            aria-label={`Ordenar ${habit.name}, posición ${i + 1} de ${habits.length}`}
            title="Arrastra para ordenar"
            className="grid h-full w-9 shrink-0 cursor-grab touch-none place-items-center text-muted hover:text-ink active:cursor-grabbing"
            onKeyDown={(e) => onKeyDown(e, i)}
            onPointerDown={(e) => onPointerDown(e, i)}
            onPointerMove={(e) => drag && setDrag({ ...drag, dy: e.clientY - drag.startY })}
            onPointerUp={() => {
              if (drag) commit(drag.from, target);
              setDrag(null);
            }}
            onPointerCancel={() => setDrag(null)}
          >
            <GripVertical size={16} strokeWidth={1.5} aria-hidden />
          </button>
          <button
            type="button"
            aria-label={`Editar ${habit.name}`}
            onClick={() => onEdit(habit)}
            className={`flex h-full min-w-0 flex-1 items-center gap-3 text-left transition-opacity ${habit.active ? "" : "opacity-50"}`}
          >
            <HabitIcon name={habit.icon} size={18} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{habit.name}</span>
              <span className="label-mono block truncate text-muted">{summary(habit)}</span>
            </span>
            {habit.reminder && (
              <Bell size={13} strokeWidth={1.5} className="mr-3 text-muted" aria-label="Con recordatorio" />
            )}
          </button>
          <Switch
            label={`${habit.name} activo`}
            checked={habit.active}
            onChange={(active) => void apply({ type: "setActive", habit: habit.id, active })}
          />
        </li>
      ))}
    </ul>
  );
}
