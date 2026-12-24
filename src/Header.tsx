import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

const dateFormat = new Intl.DateTimeFormat("es", {
  weekday: "long",
  day: "numeric",
  month: "short",
});

/** `date` llega como AAAA-MM-DD, ya en fecha local. */
function formatDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return dateFormat.format(new Date(year, month - 1, day));
}

interface Props {
  date?: string;
  met: number;
  total: number;
}

export function Header({ date, met, total }: Props) {
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    void invoke<boolean>("position_locked").then(setLocked);
    const unlisten = listen<boolean>("position-locked", (e) => setLocked(e.payload));
    return () => void unlisten.then((stop) => stop());
  }, []);

  return (
    <header
      onPointerDown={(e) => {
        if (e.button === 0) void invoke("start_drag");
      }}
      className={`flex h-10 shrink-0 items-center justify-between border-b border-line px-4 ${locked ? "" : "cursor-move"}`}
    >
      <h1 className="label-mono text-muted">{date && formatDate(date)}</h1>
      {total > 0 && (
        <p
          className={`label-mono tabular-nums ${met === total ? "text-accent" : "text-ink"}`}
          aria-label={`${met} de ${total} metas cumplidas`}
        >
          {met}/{total}
        </p>
      )}
    </header>
  );
}
