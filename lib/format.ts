/* Words for the dashboard: days, legs, directions. */

export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** {1,2,3,4,5} → "Mon–Fri"; {1,3,5} → "Mon, Wed, Fri". */
export function daysLabel(days: number[] | null | undefined): string {
  const d = [...new Set(days ?? [])].sort();
  if (d.length === 0) return "No days";
  if (d.length === 7) return "Every day";
  const run = d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  if (run && d.length >= 3) return `${DAY_SHORT[d[0]]}–${DAY_SHORT[d[d.length - 1]]}`;
  return d.map((x) => DAY_SHORT[x]).join(", ");
}

export const LEG_LABEL = { to_school: "To school", from_school: "Home" } as const;
export const DIRECTION_LABEL = {
  round: "Both ways",
  to_school: "To school only",
  from_school: "Home only",
} as const;
export const RELATIONSHIP_LABEL: Record<string, string> = {
  mother: "Mother",
  father: "Father",
  tutor: "Tutor",
  other: "Other",
};

/** "06:30:00" → "6:30 AM". */
export function timeLabel(t: string | null | undefined): string | null {
  if (!t) return null;
  const [h, m] = t.split(":").map(Number);
  const ampm = h < 12 ? "AM" : "PM";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${ampm}`;
}

/** Today's weekday (0=Sun) and date in the company's timezone. */
export function todayIn(tz: string) {
  const now = new Date();
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const wd = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(now);
  return { date, dow: DAY_SHORT.indexOf(wd), hour: Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(now)) };
}
