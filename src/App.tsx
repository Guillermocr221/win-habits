import { useEffect, useState } from "react";
import { CalendarDays, ListChecks, Settings } from "lucide-react";
import { formatDate } from "./dates";
import { Header } from "./Header";
import { HabitPanel } from "./HabitPanel";
import { isMet, liveHabits } from "./habit";
import { HabitsView } from "./HabitsView";
import { HistoryView } from "./HistoryView";
import { MiniBar, MiniView } from "./MiniView";
import { Onboarding } from "./Onboarding";
import { useView } from "./settings";
import { SettingsView } from "./SettingsView";
import { TodayView } from "./TodayView";
import type { Habit, Today } from "./types";
import { ghost, IconButton } from "./ui";
import { useNow, useToday, type Apply } from "./useToday";

type Screen = "today" | "history" | "habits" | "settings";

export default function App() {
  const { today, error, apply } = useToday();
  const mini = useView() === "mini";

  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-bg font-sans text-ink">
      {!today ? (
        mini ? <MiniBar /> : <Header title="" />
      ) : today.onboarded ? (
        <Views today={today} apply={apply} />
      ) : mini ? (
        <MiniBar>
          <p className="pl-4 text-sm">Amplía el widget para elegir tus hábitos</p>
        </MiniBar>
      ) : (
        <Onboarding apply={apply} />
      )}
      {error && (
        <p
          role="alert"
          className={`absolute inset-x-0 border-line bg-bg text-center text-xs text-ink ${mini ? "bottom-0 pb-1" : "top-10 border-b py-2"}`}
        >
          {error}
        </p>
      )}
    </div>
  );
}

function Views({ today, apply }: { today: Today; apply: Apply }) {
  const view = useView();
  const [screen, setScreen] = useState<Screen>("today");
  const [selected, setSelected] = useState<number | null>(null);
  const now = useNow(today.timer != null);

  // Al ampliar la barra se vuelve siempre a la vista de hoy.
  useEffect(() => {
    if (view === "mini") setScreen("today");
  }, [view]);

  const habits = liveHabits(today, now);
  const index = Math.max(
    0,
    habits.findIndex((h) => h.id === selected),
  );
  const select = (i: number) => setSelected(habits[i].id);

  if (view === "mini") {
    return (
      <MiniView habits={habits} timer={today.timer} index={index} onIndex={select} apply={apply} />
    );
  }

  const back = () => setScreen("today");
  const main =
    screen === "habits" ? (
      <HabitsView revision={today.revision} muted={today.muted} apply={apply} onBack={back} />
    ) : screen === "history" ? (
      <HistoryView today={today.date} revision={today.revision} habits={habits} onBack={back} />
    ) : screen === "settings" ? (
      <SettingsView muted={today.muted} apply={apply} onBack={back} />
    ) : (
      <>
        <TodayHeader date={today.date} habits={habits} onOpen={setScreen} />
        <TodayView
          date={today.date}
          habits={habits}
          timer={today.timer}
          index={index}
          onIndex={select}
          apply={apply}
        />
      </>
    );

  // El contenedor es el mismo en ambos tamaños: al cambiar no se pierde la pantalla abierta.
  return (
    <div className="flex min-h-0 flex-1">
      <div className={`flex min-w-0 flex-col ${view === "large" ? "w-[340px] shrink-0" : "flex-1"}`}>
        {main}
      </div>
      {view === "large" && habits.length > 0 && (
        <HabitPanel habit={habits[index]} today={today.date} revision={today.revision} />
      )}
    </div>
  );
}

function TodayHeader(props: { date: string; habits: Habit[]; onOpen: (screen: Screen) => void }) {
  const { date, habits, onOpen } = props;
  const met = habits.filter(isMet).length;
  return (
    <Header title={formatDate(date)}>
      {habits.length > 0 && (
        <p
          className={`label-mono px-1 tabular-nums ${met === habits.length ? "text-accent" : "text-ink"}`}
          aria-label={`${met} de ${habits.length} metas cumplidas`}
        >
          {met}/{habits.length}
        </p>
      )}
      <IconButton label="Historial" className={`${ghost} size-8`} onClick={() => onOpen("history")}>
        <CalendarDays size={16} strokeWidth={1.5} aria-hidden />
      </IconButton>
      <IconButton label="Mis hábitos" className={`${ghost} size-8`} onClick={() => onOpen("habits")}>
        <ListChecks size={17} strokeWidth={1.5} aria-hidden />
      </IconButton>
      <IconButton label="Configuración" className={`${ghost} size-8`} onClick={() => onOpen("settings")}>
        <Settings size={16} strokeWidth={1.5} aria-hidden />
      </IconButton>
    </Header>
  );
}
