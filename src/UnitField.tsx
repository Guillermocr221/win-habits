import { Chip, field } from "./ui";
import { unitHint, unitOptions } from "./units";

interface Props {
  /** Unidad de partida: decide qué alternativas se ofrecen. */
  base: string;
  unit: string;
  onUnit: (unit: string) => void;
  /** Permite escribir una unidad que no esté en la lista. */
  custom?: boolean;
}

export function UnitField({ base, unit, onUnit, custom }: Props) {
  const hint = unitHint(unit);
  return (
    <div className="flex flex-col gap-2">
      {custom && (
        <input
          aria-label="Unidad"
          className={field}
          maxLength={16}
          placeholder="Por ejemplo, vasos"
          value={unit}
          onChange={(e) => onUnit(e.target.value)}
        />
      )}
      <div role="group" aria-label="Unidades" className="flex flex-wrap gap-1.5">
        {unitOptions(base).map((option) => (
          <Chip key={option} selected={option === unit} onClick={() => onUnit(option)}>
            {option}
          </Chip>
        ))}
      </div>
      {hint && <p className="font-mono text-[11px] text-muted">{hint}</p>}
    </div>
  );
}
