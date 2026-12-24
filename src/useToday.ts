import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { Today } from "./types";

export type Run = (command: string, args?: Record<string, unknown>) => void;

/** Estado de hoy. Los datos viven en Rust; cada comando devuelve el estado nuevo. */
export function useToday() {
  const [today, setToday] = useState<Today | null>(null);
  const [error, setError] = useState<string | null>(null);

  const accept = useCallback((next: Today) => {
    setError(null);
    // Dos respuestas pueden llegar en orden distinto al que se pidieron.
    setToday((prev) => (prev && prev.revision > next.revision ? prev : next));
  }, []);

  const run = useCallback<Run>(
    (command, args) => {
      invoke<Today>(command, args).then(accept, (reason) => {
        console.error(command, reason);
        setError("No se pudo guardar el cambio");
      });
    },
    [accept],
  );

  useEffect(() => {
    const unlisten = listen<Today>("today", (event) => accept(event.payload));
    run("get_today");
    return () => void unlisten.then((stop) => stop());
  }, [accept, run]);

  return { today, error, run };
}

/** Hora actual, actualizada cada segundo solo mientras `running` sea cierto. */
export function useNow(running: boolean) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [running]);
  return now;
}
