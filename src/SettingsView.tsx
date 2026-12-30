import { Header } from "./Header";
import { setAutostart, setPositionLocked, setView, useSettings, type View } from "./settings";
import { Switch } from "./ui";
import type { Apply } from "./useToday";

const VIEWS: { view: View; name: string; note: string; shape: string }[] = [
  { view: "mini", name: "Mini", note: "Un hábito en una barra", shape: "h-2 w-9" },
  { view: "normal", name: "Normal", note: "El día completo", shape: "h-11 w-9" },
  { view: "large", name: "Grande", note: "Con el historial al lado", shape: "h-11 w-18" },
];

interface Props {
  muted: boolean;
  apply: Apply;
  onBack: () => void;
}

export function SettingsView({ muted, apply, onBack }: Props) {
  const settings = useSettings();
  return (
    <>
      <Header title="Configuración" onBack={onBack} />
      {settings && (
        <main className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
          <section aria-labelledby="size" className="border-b border-line px-4 pt-4 pb-5">
            <h2 id="size" className="label-mono text-muted">
              Tamaño
            </h2>
            <div role="group" aria-labelledby="size" className="mt-3 grid grid-cols-3 gap-2">
              {VIEWS.map(({ view, name, note, shape }) => {
                const selected = settings.view === view;
                return (
                  <button
                    key={view}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setView(view)}
                    className={`flex flex-col items-center rounded-xl border px-1.5 pt-3 pb-2.5 text-center transition-colors ${selected ? "border-ink" : "border-line text-muted hover:border-muted hover:text-ink"}`}
                  >
                    <span className="grid h-14 place-items-center" aria-hidden>
                      <span className={`flex rounded-xs border border-current ${shape}`}>
                        {view === "large" && <span className="w-1/2 border-r border-current" />}
                      </span>
                    </span>
                    <span className="mt-1.5 text-sm font-medium">{name}</span>
                    <span className="mt-0.5 text-[11px] leading-4 text-muted">{note}</span>
                  </button>
                );
              })}
            </div>
          </section>
          <Option
            name="Bloquear posición"
            note="Evita mover el widget sin querer"
            checked={settings.positionLocked}
            onChange={setPositionLocked}
          />
          <Option
            name="Silenciar avisos por hoy"
            note="Mañana vuelven solos"
            checked={muted}
            onChange={(on) => void apply({ type: "setMuted", muted: on })}
          />
          <Option
            name="Iniciar con Windows"
            note="Se abre al encender el equipo"
            checked={settings.autostart}
            onChange={setAutostart}
          />
        </main>
      )}
    </>
  );
}

function Option(props: {
  name: string;
  note: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <div className="flex h-15 items-center gap-3 border-b border-line px-4">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{props.name}</p>
        <p className="text-xs text-muted">{props.note}</p>
      </div>
      <Switch label={props.name} checked={props.checked} onChange={props.onChange} />
    </div>
  );
}
