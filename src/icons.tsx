import {
  Apple,
  BookOpen,
  Circle,
  Flower2,
  Footprints,
  GlassWater,
  Moon,
  PersonStanding,
  type LucideIcon,
} from "lucide-react";

const icons: Record<string, LucideIcon> = {
  apple: Apple,
  "book-open": BookOpen,
  "flower-2": Flower2,
  footprints: Footprints,
  "glass-water": GlassWater,
  moon: Moon,
  "person-standing": PersonStanding,
};

export function HabitIcon({ name, size }: { name: string; size: number }) {
  const Icon = icons[name] ?? Circle;
  return <Icon size={size} strokeWidth={1.5} aria-hidden />;
}
