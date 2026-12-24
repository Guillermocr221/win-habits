import { useEffect, useState, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { ChevronLeft } from "lucide-react";
import { ghost, IconButton } from "./ui";

const dateFormat = new Intl.DateTimeFormat("es", {
  weekday: "long",
  day: "numeric",
  month: "short",
});

/** `date` llega como AAAA-MM-DD, ya en fecha local. */
export function formatDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return dateFormat.format(new Date(year, month - 1, day));
}

interface Props {
  title: string;
  onBack?: () => void;
  children?: ReactNode;
}

/** Cabecera de todas las vistas: es la zona desde la que se arrastra el widget. */
export function Header({ title, onBack, children }: Props) {
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    void invoke<boolean>("position_locked").then(setLocked);
    const unlisten = listen<boolean>("position-locked", (e) => setLocked(e.payload));
    return () => void unlisten.then((stop) => stop());
  }, []);

  return (
    <header
      onPointerDown={(e) => {
        if (e.button === 0 && !(e.target as Element).closest("button")) void invoke("start_drag");
      }}
      className={`flex h-10 shrink-0 items-center gap-1 border-b border-line pr-2 ${onBack ? "pl-1" : "pl-4"} ${locked ? "" : "cursor-move"}`}
    >
      {onBack && (
        <IconButton label="Volver" className={`${ghost} size-8`} onClick={onBack}>
          <ChevronLeft size={18} strokeWidth={1.5} aria-hidden />
        </IconButton>
      )}
      <h1 className="label-mono mr-auto truncate text-muted">{title}</h1>
      {children}
    </header>
  );
}
