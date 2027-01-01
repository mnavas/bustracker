/* What a parent may see: their own children, the routes those children are on,
   and — only while one of those routes is running — that bus. Never another
   child, another home, or the rest of the fleet (docs/privacy-and-safety.md). */

import { getTx } from "@/lib/lang";
import type { Tx } from "@/lib/i18n";
import { company, coords, db, dowOf, firstName, localNow, metres, noService, type Company } from "@/lib/app/core";

export interface Child { id: string; name: string; photo_url: string | null; school: string | null; notify: boolean }

export async function children(guardianIds: string[]): Promise<Child[]> {
  if (guardianIds.length === 0) return [];
  const { data } = await db()
    .from("student_guardian")
    .select("notify, student:student_id(id, name, photo_url, status, school:school_id(name))")
    .in("guardian_id", guardianIds);
  const out = new Map<string, Child>();
  for (const row of data ?? []) {
    const s = row.student as unknown as { id: string; name: string; photo_url: string | null; status: string; school: { name: string } | null } | null;
    if (!s || s.status !== "active") continue;
    const prev = out.get(s.id);
    out.set(s.id, { id: s.id, name: s.name, photo_url: s.photo_url, school: s.school?.name ?? null, notify: (prev?.notify ?? false) || row.notify });
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export const mayView = async (guardianIds: string[], studentId: string) =>
  (await children(guardianIds)).some((c) => c.id === studentId);

type Membership = { route_id: string; leg: "to_school" | "from_school"; days_of_week: number[]; route: { name: string; direction: string; is_academy: boolean; active: boolean; school_id: string } };

async function memberships(studentId: string): Promise<Membership[]> {
  const { data } = await db().from("route_stop")
    .select("route_id, leg, days_of_week, route:route_id(name, direction, is_academy, active, school_id)")
    .eq("student_id", studentId).eq("active", true);
  return ((data ?? []) as unknown as Membership[]).filter((m) => m.route?.active);
}

const LEG = (tx: Tx) => ({ to_school: tx("Ida al colegio", "To school"), from_school: tx("Regreso a casa", "Going home") });

export interface DayLeg {
  route_id: string; route: string; leg: "to_school" | "from_school"; leg_label: string; academy: boolean;
  time: string | null; run_id: string | null; run_status: string | null; stop_status: string | null;
  boarded_at: string | null; dropped_at: string | null; absent: boolean;
  /** A person said so, not only the GPS. */
  confirmed: boolean;
}

/** A child's day: each leg they ride today, where it stands, and one status line. */
export async function childDay(studentId: string, c: Company, date?: string) {
  const tx = await getTx();
  const now = localNow(c.timezone);
  const day = date ?? now.date;
  const dow = dowOf(day);
  const supa = db();
  const mems = await memberships(studentId);
  const routeIds = [...new Set(mems.map((m) => m.route_id))];
  const [{ data: scheds }, { data: runs }, { data: abs }, off] = await Promise.all([
    routeIds.length ? supa.from("route_schedule").select("route_id, days_of_week, am_departure_time, pm_departure_time, active").in("route_id", routeIds).eq("active", true) : Promise.resolve({ data: [] as never[] }),
    routeIds.length ? supa.from("run").select("id, route_id, leg, status, started_at, ended_at").in("route_id", routeIds).eq("service_date", day) : Promise.resolve({ data: [] as never[] }),
    supa.from("absence").select("id, shift, reason, note").eq("student_id", studentId).eq("service_date", day),
    noService(day),
  ]);
  const runIds = (runs ?? []).map((r) => r.id);
  const { data: rs } = runIds.length
    ? await supa.from("run_stop").select("run_id, status, boarded_at, dropped_at, marked_by").eq("student_id", studentId).in("run_id", runIds)
    : { data: [] as { run_id: string; status: string; boarded_at: string | null; dropped_at: string | null; marked_by: string | null }[] };

  const today = mems.filter((m) => (m.days_of_week ?? []).includes(dow));
  // A holiday, unless the bus went out anyway
  const holiday = today.map((m) => off(m.route.school_id)).find(Boolean) ?? null;
  const legs: DayLeg[] = today
    .filter((m) => !off(m.route.school_id) || (runs ?? []).some((r) => r.route_id === m.route_id && r.leg === m.leg))
    .filter((m) => (scheds ?? []).some((s) => s.route_id === m.route_id && (s.days_of_week ?? []).includes(dow)))
    .map((m) => {
      const sched = (scheds ?? []).find((s) => s.route_id === m.route_id)!;
      const run = (runs ?? []).find((r) => r.route_id === m.route_id && r.leg === m.leg) ?? null;
      const stop = run ? (rs ?? []).find((x) => x.run_id === run.id) ?? null : null;
      const absent = (abs ?? []).some((a) => a.shift === "both" || a.shift === (m.leg === "to_school" ? "am" : "pm"));
      return {
        route_id: m.route_id, route: m.route.name, leg: m.leg, leg_label: LEG(tx)[m.leg], academy: m.route.is_academy,
        time: (m.leg === "to_school" ? sched.am_departure_time : sched.pm_departure_time)?.slice(0, 5) ?? null,
        run_id: run?.id ?? null, run_status: run?.status ?? null,
        stop_status: stop?.status ?? (absent ? "absent" : null),
        boarded_at: stop?.boarded_at ?? null, dropped_at: stop?.dropped_at ?? null, absent,
        confirmed: !!stop?.marked_by && stop.marked_by !== "gps",
      };
    })
    .sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99"));

  // Routes running now that the child is on but doesn't ride today: the parent may watch the bus.
  const watchable = (runs ?? []).filter((r) => ["boarding", "active"].includes(r.status) && !legs.some((l) => l.run_id === r.id)).map((r) => r.id);

  return { date: day, legs, absences: abs ?? [], status: legs.length === 0 && holiday ? { kind: "none", label: tx(`Hoy no hay bus: ${holiday}`, `No bus today: ${holiday}`) } : statusLine(tx, legs, day === now.date), watch_runs: watchable };
}


/** One line for the child's card, from the leg that matters most right now. */
function statusLine(tx: Tx, legs: DayLeg[], isToday: boolean): { kind: string; label: string } {
  if (legs.length === 0) return { kind: "none", label: tx("Hoy no tiene bus", "No bus today") };
  const live = legs.find((l) => l.run_status === "active" || l.run_status === "boarding");
  if (live && !live.absent) {
    const s = live.stop_status;
    if (live.leg === "to_school") {
      if (s === "approaching") return { kind: "near", label: tx("El bus está cerca de casa", "The bus is near home") };
      if (s === "pending") return { kind: "coming", label: tx("El bus va en camino", "The bus is on its way") };
      if (s === "onboard") return live.confirmed ? { kind: "onboard", label: tx("En el bus, rumbo al colegio", "On the bus, going to school") } : { kind: "coming", label: tx("El bus paró en casa · falta confirmar que subió", "The bus stopped at home · not yet confirmed on board") };
    } else {
      if (live.run_status === "boarding" && s === "pending") return { kind: "boarding", label: tx("Subiendo al bus en el colegio", "Getting on the bus at school") };
      if (s === "onboard" || s === "approaching") return { kind: "onboard", label: tx("En el bus, rumbo a casa", "On the bus, going home") };
      if (s === "dropped") return live.confirmed ? { kind: "home", label: tx("Llegó a casa", "Got home") } : { kind: "near", label: tx("El bus paró en casa · ¿ya llegó?", "The bus stopped at home · home already?") };
    }
    if (s === "no_show") return { kind: "missed", label: live.leg === "to_school" ? tx("No salió al bus", "Didn't come out to the bus") : live.boarded_at ? tx("Entrega pendiente · llama a la oficina", "Drop-off pending · call the office") : tx("No subió al bus", "Didn't get on the bus") };
  }
  if (legs.every((l) => l.absent)) return { kind: "absent", label: tx("Hoy no va en el bus", "Not riding today") };
  const done = [...legs].reverse().find((l) => l.run_status === "completed" && l.stop_status);
  // Going home, the run ended and nobody marked the drop-off: never say anything reassuring.
  const unconfirmed = legs.find((l) => l.leg === "from_school" && l.run_status === "completed" && (["onboard", "approaching", "pending"].includes(l.stop_status ?? "") || (["no_show", "skipped"].includes(l.stop_status ?? "") && l.boarded_at)));
  if (unconfirmed) return { kind: "missed", label: tx("Entrega sin confirmar · llama a la oficina", "Drop-off not confirmed · call the office") };
  const gpsOnly = legs.find((l) => l.leg === "from_school" && l.run_status === "completed" && l.stop_status === "dropped" && !l.confirmed);
  if (gpsOnly) return { kind: "near", label: tx("El bus paró en casa · ¿ya llegó?", "The bus stopped at home · home already?") };
  // Going to school, the run ended and nobody said this child got on
  const morning = legs.find((l) => l.leg === "to_school" && l.run_status === "completed" && (["pending", "approaching"].includes(l.stop_status ?? "") || (l.stop_status === "onboard" && !l.confirmed)));
  if (morning) return { kind: "missed", label: tx("Nadie confirmó que subió al bus", "Nobody confirmed they got on the bus") };
  const next = isToday ? legs.find((l) => !l.run_status && !l.absent) : legs.find((l) => !l.absent);
  if (next) {
    if (done?.leg === "to_school" && done.stop_status === "onboard") return { kind: "school", label: tx(`En el colegio · regreso ${next.time ?? ""}`, `At school · going home ${next.time ?? ""}`).trim() };
    return { kind: "later", label: `${next.leg_label}${next.time ? ` · ${next.time}` : ""}` };
  }
  if (done?.stop_status === "dropped") return { kind: "home", label: tx("Llegó a casa", "Got home") };
  if (done?.leg === "to_school" && done.stop_status === "onboard") return { kind: "school", label: tx("Llegó al colegio", "Got to school") };
  if (done?.stop_status === "no_show") return { kind: "missed", label: tx("No viajó hoy", "Didn't ride today") };
  return { kind: "none", label: tx("Sin viajes pendientes hoy", "No trips left today") };
}

/** The bus for each of the child's routes that is running now. */
export async function live(studentId: string) {
  const tx = await getTx();
  const c = await company();
  const day = await childDay(studentId, c);
  const supa = db();
  const runIds = [...day.legs.filter((l) => l.run_id && ["boarding", "active"].includes(l.run_status ?? "")).map((l) => l.run_id!), ...day.watch_runs];
  if (runIds.length === 0) return { stale_after_s: c.position_stale_s, runs: [] };
  const { data: runs } = await supa.from("run")
    .select("id, leg, status, bus_id, started_at, route:route_id(name, school_id), driver:driver_id(name), bus:bus_id(plate, color)")
    .in("id", runIds);
  const out = [];
  for (const r of runs ?? []) {
    const route = r.route as unknown as { name: string; school_id: string };
    const { data: pos } = r.bus_id
      ? await supa.rpc("bus_positions").eq("bus_id", r.bus_id).maybeSingle()
      : { data: null };
    const p = pos as { lat: number; lng: number; speed: number | null; updated_at: string } | null;
    const fresh = !!p && Date.now() - new Date(p.updated_at).getTime() <= c.position_stale_s * 1000;
    const { data: stop } = await supa.from("run_stop").select("id, status, marked_by, boarded_at, dropped_at").eq("run_id", r.id).eq("student_id", studentId).maybeSingle();
    const home = stop ? (await coords("run_stop_geo", [stop.id])).get(stop.id) ?? null : null;
    const school = (await coords("school_geo", [route.school_id])).get(route.school_id) ?? null;
    const waiting = !!stop && (r.leg === "to_school" ? ["pending", "approaching"] : ["onboard"]).includes(stop.status) && r.status === "active";
    const dist = p && home ? metres(p, home) : null;
    const kmh = Math.min(60, Math.max(12, p?.speed && Number(p.speed) > 8 ? Number(p.speed) : 22));
    out.push({
      run_id: r.id, route: route.name, leg: r.leg, leg_label: LEG(tx)[r.leg as "to_school"], status: r.status,
      plate: (r.bus as unknown as { plate: string } | null)?.plate ?? null,
      driver: (r.driver as unknown as { name: string } | null) ? firstName((r.driver as unknown as { name: string }).name) : null,
      bus: p ? { lat: p.lat, lng: p.lng, updated_at: p.updated_at, fresh } : null,
      riding: !!stop,
      stop: stop ? { status: stop.status, confirmed: !!stop.marked_by && stop.marked_by !== "gps", boarded_at: stop.boarded_at, dropped_at: stop.dropped_at, ...(home ?? {}) } : null,
      // Straight-line estimate, only when it means something (docs/geofencing.md §5)
      eta_min: waiting && fresh && dist != null ? Math.max(1, Math.round(dist / (kmh / 3.6) / 60)) : null,
      distance_m: waiting && fresh && dist != null ? Math.round(dist) : null,
      school: school ? { ...school } : null,
    });
  }
  return { stale_after_s: c.position_stale_s, runs: out };
}

/** Recent pickups and drop-offs (no GPS trail). */
export async function history(studentId: string) {
  const tx = await getTx();
  const supa = db();
  const c = await company();
  const since = localNow(c.timezone, new Date(Date.now() - 31 * 86400_000)).date;
  const { data } = await supa.from("run_stop")
    .select("status, boarded_at, dropped_at, marked_by, run:run_id!inner(service_date, leg, status, route:route_id(name))")
    .eq("student_id", studentId).gte("run.service_date", since);
  return (data ?? [])
    .map((s) => {
      const run = s.run as unknown as { service_date: string; leg: string; status: string; route: { name: string } } | null;
      return run && { date: run.service_date, leg: run.leg, leg_label: LEG(tx)[run.leg as "to_school"], route: run.route?.name ?? "", status: s.status, run_status: run.status, boarded_at: s.boarded_at, dropped_at: s.dropped_at, by: s.marked_by };
    })
    .filter((x): x is NonNullable<typeof x> => !!x && x.date >= since)
    .sort((a, b) => (b.date + b.leg).localeCompare(a.date + a.leg))
    .slice(0, 60);
}

/** Weekly plan: which routes the child is on and on which days (for the child screen). */
export async function plan(studentId: string) {
  const tx = await getTx();
  const mems = await memberships(studentId);
  return mems.map((m) => ({ route: m.route.name, leg: m.leg, leg_label: LEG(tx)[m.leg], days: m.days_of_week, academy: m.route.is_academy }));
}
