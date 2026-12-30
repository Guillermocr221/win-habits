/** Las fechas viajan como AAAA-MM-DD, ya en hora local. */

const long = new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "short" });
const short = new Intl.DateTimeFormat("es", { weekday: "short", day: "numeric", month: "short" });
const month = new Intl.DateTimeFormat("es", { month: "short" });

function parse(date: string) {
  const [year, m, day] = date.split("-").map(Number);
  // A mediodía, para que ningún cambio de hora altere el día.
  return new Date(year, m - 1, day, 12);
}

function toIso(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Por ejemplo, "jueves, 24 dic". */
export function formatDate(date: string) {
  return long.format(parse(date));
}

/** Por ejemplo, "jue, 24 dic". */
export function formatShortDate(date: string) {
  return short.format(parse(date));
}

export function monthName(date: string) {
  return month.format(parse(date));
}

export function addDays(date: string, days: number) {
  const result = parse(date);
  result.setDate(result.getDate() + days);
  return toIso(result);
}

/** 0 es lunes y 6, domingo. */
export function weekday(date: string) {
  return (parse(date).getDay() + 6) % 7;
}
