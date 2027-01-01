/* Parent alerts. Every alert is a `notification` row (channel "inapp"): the parent
   app and the /familia page read them as their feed and show new ones as they
   arrive. The same alert goes to closed phones through Web Push (push.ts). */

import { makeTx, type Lang, type Tx } from "@/lib/i18n";
import { companyLang } from "@/lib/lang";
import { pushAll } from "@/lib/app/push";
import { company, db, firstName, localNow, type Company } from "@/lib/app/core";

export type AlertKind =
  | "bus_approaching" | "child_boarded" | "child_dropped" | "run_started"
  | "child_missed" | "run_delayed" | "incident" | "run_cancelled" | "absence_ack" | "admin_broadcast";

const OPTIONAL: Partial<Record<AlertKind, keyof Company>> = {
  bus_approaching: "notify_on_approach",
  child_boarded: "notify_on_board",
  child_dropped: "notify_on_drop",
  run_started: "notify_on_run_start",
};
/** Not worth waking anyone during quiet hours. */
const QUIET_SKIPS: AlertKind[] = ["bus_approaching", "run_started"];
/** A child may not be where they should. Someone in the family always hears these. */
const SAFETY: AlertKind[] = ["child_missed", "incident"];

function inQuietHours(c: Company) {
  if (!c.quiet_hours_start || !c.quiet_hours_end) return false;
  const now = localNow(c.timezone).hm;
  const s = c.quiet_hours_start.slice(0, 5), e = c.quiet_hours_end.slice(0, 5);
  return s <= e ? now >= s && now < e : now >= s || now < e;
}

/** What each guardian reads: their latest phone or browser, else the office's language. */
async function guardianLangs(ids: string[]): Promise<(id: string) => Lang> {
  const office = (await companyLang()) ?? "es";
  if (!ids.length) return () => office;
  // One account may stand behind several guardian rows: its phones count for all of them.
  const { data: gs } = await db().from("guardian").select("id, auth_user_id").in("id", ids);
  const users = [...new Set((gs ?? []).map((g) => g.auth_user_id).filter(Boolean))];
  if (!users.length) return () => office;
  const { data: all } = await db().from("guardian").select("id, auth_user_id").in("auth_user_id", users);
  const { data: devs } = await db().from("device").select("guardian_id, lang").in("guardian_id", (all ?? []).map((g) => g.id))
    .eq("revoked", false).not("lang", "is", null).order("last_seen_at", { ascending: false, nullsFirst: false });
  const userOf = new Map([...(all ?? []), ...(gs ?? [])].map((g) => [g.id, g.auth_user_id]));
  return (id) => {
    const u = userOf.get(id);
    return ((u && devs?.find((d) => userOf.get(d.guardian_id) === u)?.lang) as Lang | undefined) ?? office;
  };
}

/**
 * Tell the guardians of these students, each in their phone's language. `text(childName, tx)` gives the title and body;
 * the child's first name is filled in per student.
 */
export async function alert(
  kind: AlertKind,
  opts: { runId?: string | null; studentIds: string[]; text: (child: string, tx: Tx) => { title: string; body: string }; only?: string[]; payload?: object },
) {
  if (opts.studentIds.length === 0) return 0;
  const c = await company();
  const flag = OPTIONAL[kind];
  if (flag && !c[flag]) return 0;
  if (QUIET_SKIPS.includes(kind) && inQuietHours(c)) return 0;

  const supa = db();
  const [{ data: links }, { data: kids }] = await Promise.all([
    supa.from("student_guardian").select("student_id, guardian_id, notify, guardian:guardian_id(status)").in("student_id", opts.studentIds),
    supa.from("student").select("id, name").in("id", opts.studentIds),
  ]);
  const nameOf = new Map((kids ?? []).map((k) => [k.id, firstName(k.name)]));
  const active = (links ?? []).filter((l) => (l.guardian as unknown as { status: string } | null)?.status === "active");
  // Everyone in the family turned alerts off: a safety alert still goes to all of them.
  const nobody = (sid: string) => SAFETY.includes(kind) && !active.some((l) => l.student_id === sid && l.notify);
  const langOf = await guardianLangs([...new Set(active.map((l) => l.guardian_id as string))]);
  const rows = active
    .filter((l) => l.notify || kind === "absence_ack" || nobody(l.student_id))
    .filter((l) => !opts.only || opts.only.includes(l.guardian_id))
    .map((l) => {
      const tx = makeTx(langOf(l.guardian_id));
      const t = opts.text(nameOf.get(l.student_id) ?? tx("Tu hijo/a", "Your child"), tx);
      return {
        guardian_id: l.guardian_id, student_id: l.student_id, run_id: opts.runId ?? null, kind,
        channel: "inapp", status: "sent", sent_at: new Date().toISOString(),
        title: t.title, body: t.body, payload: opts.payload ?? null,
      };
    });
  if (!rows.length) return 0;
  const { error } = await supa.from("notification").insert(rows);
  if (error) console.error("alert not saved:", kind, error.message);
  if (kind !== "absence_ack") {
    void pushAll(rows.map((r) => ({
      guardian_id: r.guardian_id, title: r.title, body: r.body, tag: `${r.kind}-${r.student_id}-${r.run_id ?? ""}`,
      urgent: !QUIET_SKIPS.includes(kind),
    })));
  }
  return rows.length;
}
