import type { Tx } from "@/lib/i18n";
/* Numbers for the reports. Pure functions: tested in tests/unit. */

export type Leg = "to_school" | "from_school";
export interface StopRow { status: string; marked_by: string | null; boarded_at: string | null; dropped_at: string | null }

/** What happened to one child on one run, and whether a person (not the GPS) saw it. */
export type Outcome = "confirmed" | "gps" | "open" | "missed" | "absent" | "waiting";

export function outcome(leg: Leg, runStatus: string, s: StopRow): Outcome {
  if (s.status === "absent") return "absent";
  const done = leg === "to_school" ? s.status === "onboard" || s.status === "dropped" : s.status === "dropped";
  const byPerson = !!s.marked_by && s.marked_by !== "gps";
  if (done) return byPerson ? "confirmed" : "gps";
  // Got on at school and never got off: that is not "didn't ride"
  if (leg === "from_school" && s.boarded_at) return runStatus === "completed" ? "open" : "waiting";
  if (s.status === "no_show" || s.status === "skipped") return "missed";
  return runStatus === "completed" ? "open" : "waiting";
}

export const OUTCOME = (tx: Tx): Record<Outcome, { label: string; tone: string }> => ({
  confirmed: { label: tx("Confirmado", "Confirmed"), tone: "go" }, gps: { label: tx("Solo GPS", "GPS only"), tone: "yellow" }, open: { label: tx("Sin confirmar", "Not confirmed"), tone: "stop" },
  missed: { label: tx("No viajó", "Didn't ride"), tone: "" }, absent: { label: tx("La familia avisó", "The family said so"), tone: "" }, waiting: { label: tx("En curso", "Under way"), tone: "busy" },
});
export const MARKED = (tx: Tx): Record<string, string> => ({ gps: "GPS", driver: tx("Conductor", "Driver"), monitor: tx("Acompañante", "Companion"), guardian: tx("Familia", "Family") });

/** Minutes from local midnight of an instant. */
export function localMinutes(iso: string, tz: string): number {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso)).split(":").map(Number);
  return h * 60 + m;
}
/** Minutes a run left after its planned time (negative: early). null when it has no planned time. */
export function lateBy(startedAt: string | null, planned: string | null, tz: string): number | null {
  if (!startedAt || !planned) return null;
  const [h, m] = planned.split(":").map(Number);
  return localMinutes(startedAt, tz) - (h * 60 + m);
}
export const ON_TIME_MIN = 5;

export function tally(leg: Leg, status: string, stops: StopRow[]): Record<Outcome, number> {
  const t: Record<Outcome, number> = { confirmed: 0, gps: 0, open: 0, missed: 0, absent: 0, waiting: 0 };
  for (const s of stops) t[outcome(leg, status, s)]++;
  return t;
}

/** Share of rides a person confirmed, of those that should have been confirmed. */
export function confirmedShare(t: Record<Outcome, number>): number | null {
  const all = t.confirmed + t.gps + t.open;
  return all ? Math.round((t.confirmed / all) * 100) : null;
}

/** One CSV cell. Spreadsheets run text that starts with = + - @ as a formula: a quote stops it. */
export function cell(v: unknown): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const csv = (rows: unknown[][]) => "\ufeff" + rows.map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";

/** YYYY-MM-DD or null, and never a date that doesn't exist. */
export function day(v: unknown): string | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T12:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : v;
}
export const addDays = (d: string, n: number) => new Date(new Date(`${d}T12:00:00Z`).getTime() + n * 86400_000).toISOString().slice(0, 10);
