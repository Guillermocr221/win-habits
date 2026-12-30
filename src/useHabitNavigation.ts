import { useEffect, useRef, type WheelEvent } from "react";

const WHEEL_STEP = 60;
const WHEEL_PAUSE = 180;

/** Cambiar de hábito con el teclado y con la rueda del mouse. */
export function useHabitNavigation(index: number, count: number, onIndex: (index: number) => void) {
  const wheel = useRef({ sum: 0, last: 0, moved: 0 });
  const last = count - 1;

  const go = (next: number) => onIndex(Math.max(0, Math.min(last, next)));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === "ArrowLeft") go(index - 1);
      else if (e.key === "ArrowRight") go(index + 1);
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(last);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onWheel = (e: WheelEvent) => {
    const state = wheel.current;
    const now = performance.now();
    if (now - state.last > 200) state.sum = 0;
    state.last = now;
    state.sum += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(state.sum) < WHEEL_STEP || now - state.moved < WHEEL_PAUSE) return;
    go(index + Math.sign(state.sum));
    state.sum = 0;
    state.moved = now;
  };

  return { go, onWheel };
}
