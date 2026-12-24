import type { ButtonHTMLAttributes, ReactNode } from "react";

const pill =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium disabled:opacity-40";

export const primary = `${pill} bg-white text-black transition-opacity enabled:hover:opacity-85 enabled:active:opacity-70`;
export const outline = `${pill} border border-line text-ink transition-colors enabled:hover:border-muted enabled:active:bg-line`;
export const ghost =
  "grid shrink-0 place-items-center rounded-full text-muted transition-colors enabled:hover:text-ink disabled:opacity-25";
export const field =
  "w-full rounded-lg border border-line bg-bg px-3 h-9 text-sm outline-none transition-colors placeholder:text-muted focus:border-muted";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  children: ReactNode;
}

export function IconButton({ label, children, ...rest }: IconButtonProps) {
  return (
    <button type="button" aria-label={label} title={label} {...rest}>
      {children}
    </button>
  );
}

export function Chip(props: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={props.selected}
      onClick={props.onClick}
      className={`h-7 rounded-full border px-3 text-xs transition-colors ${props.selected ? "border-ink text-ink" : "border-line text-muted hover:border-muted hover:text-ink"}`}
    >
      {props.children}
    </button>
  );
}

/** Interruptor. Blanco al activarse: el verde se reserva para el progreso. */
export function Switch(props: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.checked}
      aria-label={props.label}
      onClick={() => props.onChange(!props.checked)}
      className={`flex h-5 w-9 shrink-0 items-center rounded-full border px-0.5 transition-colors ${props.checked ? "border-white bg-white" : "border-line bg-transparent hover:border-muted"}`}
    >
      <span
        className={`size-3.5 rounded-full transition-transform duration-150 ${props.checked ? "translate-x-4 bg-black" : "bg-muted"}`}
      />
    </button>
  );
}

const NUMBER = /^\d*[.,]?\d*$/;

/** Número escrito a mano, con coma o punto. `null` si aún no es válido. */
export function parseNumber(text: string) {
  const clean = text.trim().replace(",", ".");
  const value = Number(clean);
  return clean !== "" && Number.isFinite(value) ? value : null;
}

export function NumberInput(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <input
      type="text"
      inputMode="decimal"
      maxLength={9}
      aria-label={props.label}
      aria-invalid={!parseNumber(props.value)}
      value={props.value}
      onFocus={(e) => e.target.select()}
      onChange={(e) => NUMBER.test(e.target.value) && props.onChange(e.target.value)}
      className={`${field} tabular-nums aria-invalid:border-ink ${props.className ?? ""}`}
    />
  );
}
