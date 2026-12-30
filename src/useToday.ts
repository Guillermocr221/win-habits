import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { Change, Entry, HabitConfig, Stats, Today } from "./types";

/** Aplica un cambio. Devuelve si se guardó. */
export type Apply = (change: Change) => Promise<boolean>;

/** Estado de hoy. Los datos viven en Rust; cada cambio devuelve el estado nuevo. */
export function useToday() {
  const [today, setToday] = useState<Today | null>(null);
  const [error, setError] = useState<string | null>(null);

  const accept = useCallback((next: Today) => {
    setError(null);
    // Dos respuestas pueden llegar en orden distinto al que se pidieron.
    setToday((prev) => (prev && prev.revision > next.revision ? prev : next));
  }, []);

  const apply = useCallback<Apply>(
    async (change) => {
      try {
        accept(await invoke<Today>("apply_change", { change }));
        return true;
      } catch (reason) {
        console.error(change.type, reason);
        setError("No se pudo guardar el cambio");
        return false;
      }
    },
    [accept],
  );

  useEffect(() => {
    const unlisten = listen<Today>("today", (event) => accept(event.payload));
    invoke<Today>("get_today").then(accept, (reason) => {
      console.error(reason);
      setError("No se pudieron leer los datos");
    });
    return () => void unlisten.then((stop) => stop());
  }, [accept]);

  return { today, error, apply };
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

/** Lista completa de hábitos. Se vuelve a leer cuando cambia `revision`. */
export function useHabits(revision: number) {
  const [habits, setHabits] = useState<HabitConfig[] | null>(null);
  useEffect(() => {
    let current = true;
    invoke<HabitConfig[]>("list_habits").then(
      (list) => current && setHabits(list),
      (reason) => console.error(reason),
    );
    return () => {
      current = false;
    };
  }, [revision]);
  return habits;
}

/** Registros desde `from` (AAAA-MM-DD). Se vuelven a leer cuando cambia `revision`. */
export function useHistory(from: string, revision: number) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  useEffect(() => {
    let current = true;
    invoke<Entry[]>("get_history", { from }).then(
      (list) => current && setEntries(list),
      (reason) => console.error(reason),
    );
    return () => {
      current = false;
    };
  }, [from, revision]);
  return entries;
}

/** Racha y días cumplidos. `met` hace que se actualice al cumplir con el temporizador. */
export function useStats(habit: number, revision: number, met: boolean) {
  const [stats, setStats] = useState<{ habit: number; stats: Stats } | null>(null);
  useEffect(() => {
    let current = true;
    invoke<Stats>("get_stats", { habit }).then(
      (next) => current && setStats({ habit, stats: next }),
      (reason) => console.error(reason),
    );
    return () => {
      current = false;
    };
  }, [habit, revision, met]);
  // Mientras llegan los de otro hábito no se muestran los del anterior.
  return stats?.habit === habit ? stats.stats : null;
}
