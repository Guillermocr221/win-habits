import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { startDrag, useSettings } from "./settings";
import { ghost, IconButton } from "./ui";

interface Props {
  title: string;
  onBack?: () => void;
  children?: ReactNode;
}

/** Cabecera de todas las vistas: es la zona desde la que se arrastra el widget. */
export function Header({ title, onBack, children }: Props) {
  const locked = useSettings()?.positionLocked;

  return (
    <header
      onPointerDown={(e) => {
        if (e.button === 0 && !(e.target as Element).closest("button")) startDrag();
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
