import { useEffect, useRef, useState, type PointerEvent, type ReactNode, type WheelEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const DRAG_START = 6;
const DRAG_COMMIT = 50;
const WHEEL_STEP = 60;
const WHEEL_PAUSE = 180;

interface Props {
  index: number;
  onIndex: (index: number) => void;
  slides: { key: string; label: string; content: ReactNode }[];
}

export function Carousel({ index, onIndex, slides }: Props) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<number | null>(null);
  const wheel = useRef({ sum: 0, last: 0, moved: 0 });
  const last = slides.length - 1;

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

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 || (e.target as Element).closest("button, input")) return;
    start.current = e.clientX;
  };
  const onPointerMove = (e: PointerEvent) => {
    if (start.current === null) return;
    const moved = e.clientX - start.current;
    if (!dragging) {
      if (Math.abs(moved) < DRAG_START) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
    }
    // En los extremos ofrece resistencia.
    const edge = (index === 0 && moved > 0) || (index === last && moved < 0);
    setOffset(edge ? moved / 3 : moved);
  };
  const endDrag = (commit: boolean) => {
    if (commit && offset <= -DRAG_COMMIT) go(index + 1);
    if (commit && offset >= DRAG_COMMIT) go(index - 1);
    start.current = null;
    setDragging(false);
    setOffset(0);
  };

  return (
    <section
      aria-roledescription="carrusel"
      aria-label="Hábitos de hoy"
      className="relative h-full touch-pan-y overflow-hidden"
      onWheel={onWheel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => endDrag(true)}
      onPointerCancel={() => endDrag(false)}
    >
      <div
        className={`flex h-full ${dragging ? "" : "transition-transform duration-200 ease-out"}`}
        style={{ transform: `translateX(calc(${index * -100}% + ${offset}px))` }}
      >
        {slides.map((slide, i) => (
          <div
            key={slide.key}
            role="group"
            aria-roledescription="diapositiva"
            aria-label={slide.label}
            inert={i !== index}
            className="h-full w-full shrink-0"
          >
            {slide.content}
          </div>
        ))}
      </div>
      <Arrow side="left" disabled={index === 0} onClick={() => go(index - 1)} />
      <Arrow side="right" disabled={index === last} onClick={() => go(index + 1)} />
    </section>
  );
}

function Arrow(props: { side: "left" | "right"; disabled: boolean; onClick: () => void }) {
  const { side, disabled, onClick } = props;
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  const label = side === "left" ? "Hábito anterior" : "Hábito siguiente";
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`absolute top-[45%] grid size-9 -translate-y-1/2 place-items-center rounded-full text-muted transition-colors hover:text-ink disabled:opacity-25 disabled:hover:text-muted ${side === "left" ? "left-3" : "right-3"}`}
    >
      <Icon size={20} strokeWidth={1.5} aria-hidden />
    </button>
  );
}
