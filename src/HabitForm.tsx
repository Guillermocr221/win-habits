import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { formatNumber } from "./habit";
import { Header } from "./Header";
import { HabitIcon, iconOptions } from "./icons";
import { isValid } from "./reminder";
import { ReminderField } from "./ReminderField";
import type { HabitConfig, HabitKind } from "./types";
import { Chip, field, NumberInput, outline, parseNumber, primary } from "./ui";
import { UnitField } from "./UnitField";
import { conversion, convert, displayGoal, isConvertible, toTarget } from "./units";
import type { Apply } from "./useToday";

const KINDS: { kind: HabitKind; label: string; help: string; goal: string; unit: string }[] = [
  { kind: "counter", label: "Contador", help: "Sumas y restas con un botón", goal: "8", unit: "veces" },
  { kind: "timer", label: "Tiempo", help: "Un cronómetro que inicias y pausas", goal: "20", unit: "min" },
  { kind: "check", label: "Sí / No", help: "Lo marcas como hecho", goal: "1", unit: "" },
  { kind: "amount", label: "Cantidad", help: "Escribes el total del día", goal: "10", unit: "páginas" },
];

interface Props {
  /** `null` para crear uno nuevo. */
  habit: HabitConfig | null;
  apply: Apply;
  onClose: () => void;
}

export function HabitForm({ habit, apply, onClose }: Props) {
  const [name, setName] = useState(habit?.name ?? "");
  const [icon, setIcon] = useState(habit?.icon ?? "target");
  const [kind, setKind] = useState<HabitKind>(habit?.kind ?? "counter");
  const [unit, setUnit] = useState(habit?.unit ?? "veces");
  // Última unidad convertible, por si se escribe la nueva letra a letra.
  const [anchor, setAnchor] = useState(unit);
  const [goal, setGoal] = useState(habit ? formatNumber(displayGoal(habit)) : "8");
  const [reminder, setReminder] = useState(habit?.reminder ?? null);
  const [step, setStep] = useState(formatNumber(habit?.step ?? 1));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const measured = kind === "counter" || kind === "amount";
  const goalValue = kind === "check" ? 1 : parseNumber(goal);
  const stepValue = kind === "counter" ? parseNumber(step) : 1;
  const valid = name.trim() !== "" && !!goalValue && !!stepValue && (!reminder || isValid(reminder));

  const changeKind = (next: (typeof KINDS)[number]) => {
    setKind(next.kind);
    setUnit(next.unit);
    setAnchor(next.unit);
    setGoal(next.goal);
    setStep("1");
  };

  const changeUnit = (next: string) => {
    if (conversion(anchor, next) !== 1) {
      if (goalValue) setGoal(formatNumber(convert(goalValue, anchor, next)));
      if (stepValue) setStep(formatNumber(convert(stepValue, anchor, next)));
    }
    if (isConvertible(next)) setAnchor(next);
    setUnit(next);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    const target = toTarget({ kind, unit: habit?.unit ?? unit }, goalValue, stepValue, unit.trim());
    const fields = { name, icon, target, reminder };
    const saved = await apply(
      habit ? { type: "update", habit: habit.id, ...fields } : { type: "create", kind, ...fields },
    );
    if (saved) onClose();
  };

  const archive = async () => {
    if (habit && (await apply({ type: "setArchived", habit: habit.id, archived: true }))) onClose();
  };

  return (
    <>
      <Header title={habit ? "Editar hábito" : "Nuevo hábito"} onBack={onClose} />
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
          <Field label="Nombre">
            <input
              aria-label="Nombre"
              className={field}
              maxLength={40}
              autoFocus={!habit}
              placeholder="Por ejemplo, tomar vitaminas"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>

          {!habit && (
            <Field label="Tipo">
              <div role="group" aria-label="Tipo" className="flex flex-wrap gap-1.5">
                {KINDS.map((option) => (
                  <Chip key={option.kind} selected={option.kind === kind} onClick={() => changeKind(option)}>
                    {option.label}
                  </Chip>
                ))}
              </div>
              <p className="text-xs text-muted">{KINDS.find((k) => k.kind === kind)?.help}</p>
            </Field>
          )}

          {kind !== "check" && (
            <div className="flex gap-3">
              <Field label={kind === "timer" ? "Meta (min)" : "Meta"}>
                <NumberInput label="Meta diaria" value={goal} onChange={setGoal} />
              </Field>
              {kind === "counter" && (
                <Field label="Incremento">
                  <NumberInput label="Incremento" value={step} onChange={setStep} />
                </Field>
              )}
            </div>
          )}

          {measured && (
            <Field label="Unidad">
              <UnitField base={habit?.unit ?? unit} unit={unit} onUnit={changeUnit} custom />
            </Field>
          )}

          <Field label="Recordatorio">
            <ReminderField reminder={reminder} onReminder={setReminder} />
          </Field>

          <Field label="Ícono">
            <div role="group" aria-label="Ícono" className="grid grid-cols-8 gap-1">
              {iconOptions.map((option) => (
                <button
                  key={option.name}
                  type="button"
                  title={option.label}
                  aria-label={option.label}
                  aria-pressed={option.name === icon}
                  onClick={() => setIcon(option.name)}
                  className={`grid h-8 place-items-center rounded-lg border transition-colors ${option.name === icon ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"}`}
                >
                  <HabitIcon name={option.name} size={17} />
                </button>
              ))}
            </div>
          </Field>

          {habit && (
            <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
              <p className="text-xs text-muted">Al archivarlo se conserva su historial.</p>
              <button
                type="button"
                onClick={archive}
                className="text-xs text-ink underline-offset-4 hover:underline"
              >
                Archivar
              </button>
            </div>
          )}
        </div>
        <div className="flex shrink-0 justify-end gap-2 border-t border-line p-3">
          <button type="button" className={outline} onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className={primary} disabled={!valid}>
            {habit ? "Guardar" : "Crear"}
          </button>
        </div>
      </form>
    </>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <span className="label-mono text-muted" aria-hidden>
        {label}
      </span>
      {children}
    </div>
  );
}
