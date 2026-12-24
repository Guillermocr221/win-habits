import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

const dateFormat = new Intl.DateTimeFormat("es", {
  weekday: "long",
  day: "numeric",
  month: "short",
});

export function Header() {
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
      className={`flex h-10 shrink-0 items-center border-b border-line px-4 ${locked ? "" : "cursor-move"}`}
    >
      <h1 className="label-mono text-muted">{dateFormat.format(new Date())}</h1>
    </header>
  );
}
