import type { ReactNode } from "react";

interface Props {
  size: number;
  stroke: number;
  /** Entre 0 y 1. */
  progress: number;
  children?: ReactNode;
}

export function Ring({ size, stroke, progress, children }: Props) {
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;
  const circle = {
    cx: size / 2,
    cy: size / 2,
    r: radius,
    fill: "none",
    strokeWidth: stroke,
  };
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90" aria-hidden>
        <circle {...circle} className="stroke-track" />
        {progress > 0 && (
          <circle
            {...circle}
            className="stroke-accent transition-[stroke-dashoffset] duration-250 ease-out"
            strokeLinecap="round"
            strokeDasharray={length}
            strokeDashoffset={length * (1 - progress)}
          />
        )}
      </svg>
      <div className="relative">{children}</div>
    </div>
  );
}
