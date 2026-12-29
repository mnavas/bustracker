/* Words for the dashboard: days, legs, directions. */

export const DAY_SHORT = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/** {1,2,3,4,5} → "lun–vie"; {1,3,5} → "lun, mié, vie". */
export function daysLabel(days: number[] | null | undefined): string {
  const d = [...new Set(days ?? [])].sort();
  if (d.length === 0) return "Sin días";
  if (d.length === 7) return "Todos los días";
  const run = d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  if (run && d.length >= 3) return `${DAY_SHORT[d[0]]}–${DAY_SHORT[d[d.length - 1]]}`;
  return d.map((x) => DAY_SHORT[x]).join(", ");
}

export const LEG_LABEL = { to_school: "Ida al colegio", from_school: "Regreso a casa" } as const;
export const DIRECTION_LABEL = {
  round: "Ida y regreso",
  to_school: "Solo ida",
  from_school: "Solo regreso",
} as const;
export const RELATIONSHIP_LABEL: Record<string, string> = {
  mother: "Madre",
  father: "Padre",
  tutor: "Tutor/a",
  other: "Otro",
};

/** "06:30:00" → "06:30". */
export function timeLabel(t: string | null | undefined): string | null {
  if (!t) return null;
  return t.slice(0, 5);
}

/** Today's weekday (0=Sun) and date in the company's timezone. */
export function todayIn(tz: string) {
  const now = new Date();
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const wd = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(now);
  return { date, dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(wd), hour: Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(now)) };
}
