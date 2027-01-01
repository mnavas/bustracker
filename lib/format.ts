import type { Tx } from "@/lib/i18n";
/* Words for the dashboard: days, legs, directions. */

export const DAY_SHORT = (tx: Tx) => [tx("dom", "Sun"), tx("lun", "Mon"), tx("mar", "Tue"), tx("mié", "Wed"), tx("jue", "Thu"), tx("vie", "Fri"), tx("sáb", "Sat")];

/** {1,2,3,4,5} → "lun–vie"; {1,3,5} → "lun, mié, vie". */
export function daysLabel(tx: Tx, days: number[] | null | undefined): string {
  const d = [...new Set(days ?? [])].sort();
  if (d.length === 0) return tx("Sin días", "No days");
  if (d.length === 7) return tx("Todos los días", "Every day");
  const run = d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  if (run && d.length >= 3) return `${DAY_SHORT(tx)[d[0]]}–${DAY_SHORT(tx)[d[d.length - 1]]}`;
  return d.map((x) => DAY_SHORT(tx)[x]).join(", ");
}

export const LEG_LABEL = (tx: Tx) => ({ to_school: tx("Ida al colegio", "To school"), from_school: tx("Regreso a casa", "Going home") } as const);
export const DIRECTION_LABEL = (tx: Tx) => ({
  round: tx("Ida y regreso", "Both ways"),
  to_school: tx("Solo ida", "To school only"),
  from_school: tx("Solo regreso", "Going home only"),
} as const);
export const RELATIONSHIP_LABEL = (tx: Tx): Record<string, string> => ({
  mother: tx("Madre", "Mother"),
  father: tx("Padre", "Father"),
  tutor: tx("Tutor/a", "Guardian"),
  other: tx("Otro", "Other"),
});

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
