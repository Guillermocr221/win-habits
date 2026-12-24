import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { formatNumber } from "./habit";
import { describe, parseTime, toTime } from "./reminder";
import type { Reminder } from "./types";
import { Chip, field, NumberInput, parseNumber } from "./ui";

const INTERVAL: Reminder = { mode: "interval", every: 120, start: 9 * 60, end: 21 * 60 };
const FIXED: Reminder = { mode: "fixed", at: 20 * 60 };

interface Props {
  reminder: Reminder | null;
  onReminder: (reminder: Reminder | null) => void;
}

export function ReminderField({ reminder, onReminder }: Props) {
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Recordatorio" className="flex flex-wrap gap-1.5">
        <Chip selected={!reminder} onClick={() => onReminder(null)}>
          Ninguno
        </Chip>
        <Chip
          selected={reminder?.mode === "interval"}
          onClick={() => reminder?.mode !== "interval" && onReminder(INTERVAL)}
        >
          Cada X horas
        </Chip>
        <Chip
          selected={reminder?.mode === "fixed"}
          onClick={() => reminder?.mode !== "fixed" && onReminder(FIXED)}
        >
          Hora fija
        </Chip>
      </div>
      {reminder?.mode === "interval" && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          Cada
          <Hours minutes={reminder.every} onMinutes={(every) => onReminder({ ...reminder, every })} />
          h, de
          <TimeInput
            label="Desde"
            minutes={reminder.start}
            onMinutes={(start) => onReminder({ ...reminder, start })}
          />
          a
          <TimeInput
            label="Hasta"
            minutes={reminder.end}
            onMinutes={(end) => onReminder({ ...reminder, end })}
          />
        </div>
      )}
      {reminder?.mode === "fixed" && (
        <div className="flex items-center gap-2 text-xs text-muted">
          A las
          <TimeInput
            label="Hora del aviso"
            minutes={reminder.at}
            onMinutes={(at) => onReminder({ ...reminder, at })}
          />
        </div>
      )}
      {reminder && <p className="text-xs text-muted">{describe(reminder)}</p>}
      {reminder && <BlockedWarning />}
    </div>
  );
}

/** Avisa si Windows no va a mostrar los recordatorios. */
function BlockedWarning() {
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    const check = () => void invoke<boolean>("notifications_blocked").then(setBlocked);
    check();
    // Al volver de la configuración de Windows.
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, []);

  if (!blocked) return null;
  return (
    <div role="status" className="border-l border-ink pl-3 text-xs">
      <p>Windows tiene las notificaciones desactivadas, así que no verás los avisos.</p>
      <button
        type="button"
        className="mt-1 text-muted underline underline-offset-4 hover:text-ink"
        onClick={() => void invoke("open_notification_settings")}
      >
        Abrir configuración
      </button>
    </div>
  );
}

function Hours(props: { minutes: number; onMinutes: (minutes: number) => void }) {
  const [text, setText] = useState(formatNumber(props.minutes / 60));
  return (
    <NumberInput
      label="Horas entre avisos"
      value={text}
      onChange={(next) => {
        setText(next);
        // Vacío o a medias cuenta como 0, que el formulario no deja guardar.
        props.onMinutes(Math.round((parseNumber(next) ?? 0) * 60));
      }}
      className="h-8! w-11! px-1! text-center text-ink"
    />
  );
}

function TimeInput(props: { label: string; minutes: number; onMinutes: (m: number) => void }) {
  return (
    <input
      type="time"
      required
      aria-label={props.label}
      value={toTime(props.minutes)}
      onChange={(e) => {
        const minutes = parseTime(e.target.value);
        if (minutes !== null) props.onMinutes(minutes);
      }}
      className={`${field} h-8! w-auto! px-2! text-ink tabular-nums [&::-webkit-calendar-picker-indicator]:hidden`}
    />
  );
}
