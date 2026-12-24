import { useState } from "react";
import { CalendarDays, ListChecks } from "lucide-react";
import { formatDate } from "./dates";
import { Header } from "./Header";
import { isMet, liveHabits } from "./habit";
import { HabitsView } from "./HabitsView";
import { HistoryView } from "./HistoryView";
import { Onboarding } from "./Onboarding";
import { TodayView } from "./TodayView";
import type { Today } from "./types";
import { ghost, IconButton } from "./ui";
import { useNow, useToday, type Apply } from "./useToday";

export default function App() {
  const { today, error, apply } = useToday();

  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-bg font-sans text-ink">
      {!today ? (
        <Header title="" />
      ) : today.onboarded ? (
        <Views today={today} apply={apply} />
      ) : (
        <Onboarding apply={apply} />
      )}
      {error && (
        <p
          role="alert"
          className="absolute inset-x-0 top-10 border-b border-line bg-bg py-2 text-center text-xs text-ink"
        >
          {error}
        </p>
      )}
    </div>
  );
}

function Views({ today, apply }: { today: Today; apply: Apply }) {
  const [view, setView] = useState<"today" | "history" | "habits">("today");
  const [selected, setSelected] = useState<number | null>(null);
  const now = useNow(today.timer != null);

  if (view === "habits") {
    return (
      <HabitsView
        revision={today.revision}
        muted={today.muted}
        apply={apply}
        onBack={() => setView("today")}
      />
    );
  }

  const habits = liveHabits(today, now);
  if (view === "history") {
    return (
      <HistoryView
        today={today.date}
        revision={today.revision}
        habits={habits}
        onBack={() => setView("today")}
      />
    );
  }

  const met = habits.filter(isMet).length;
  return (
    <>
      <Header title={formatDate(today.date)}>
        {habits.length > 0 && (
          <p
            className={`label-mono px-1 tabular-nums ${met === habits.length ? "text-accent" : "text-ink"}`}
            aria-label={`${met} de ${habits.length} metas cumplidas`}
          >
            {met}/{habits.length}
          </p>
        )}
        <IconButton label="Historial" className={`${ghost} size-8`} onClick={() => setView("history")}>
          <CalendarDays size={16} strokeWidth={1.5} aria-hidden />
        </IconButton>
        <IconButton label="Mis hábitos" className={`${ghost} size-8`} onClick={() => setView("habits")}>
          <ListChecks size={17} strokeWidth={1.5} aria-hidden />
        </IconButton>
      </Header>
      <TodayView
        date={today.date}
        habits={habits}
        timer={today.timer}
        selected={selected}
        onSelect={setSelected}
        apply={apply}
      />
    </>
  );
}
