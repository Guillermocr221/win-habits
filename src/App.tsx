import { Header } from "./Header";
import { isMet, liveHabits } from "./habit";
import { TodayView } from "./TodayView";
import { useNow, useToday } from "./useToday";

export default function App() {
  const { today, error, run } = useToday();
  const now = useNow(today?.timer != null);
  const habits = today ? liveHabits(today, now) : [];

  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-bg font-sans text-ink">
      <Header date={today?.date} met={habits.filter(isMet).length} total={habits.length} />
      {today && (
        <TodayView date={today.date} habits={habits} timer={today.timer} run={run} />
      )}
      {error && (
        <p role="alert" className="absolute inset-x-0 top-12 text-center text-xs text-ink">
          {error}
        </p>
      )}
    </div>
  );
}
