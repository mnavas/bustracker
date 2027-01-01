/* Runs for the driver app: what's scheduled today, starting a run (its roster with
   absences applied), the school muster, stop actions, ending, and the
   distance-to-home engine that turns streamed positions into pickups, drop-offs
   and parent alerts (docs/geofencing.md). The server decides; the phone only drives. */

import { alert } from "@/lib/app/notify";
import { makeTx, type Tx } from "@/lib/i18n";
import { companyLang } from "@/lib/lang";
import { company, coords, db, dowOf, firstName, localNow, metres, noService, wkt, type Company, type DriverDevice } from "@/lib/app/core";

export type Leg = "to_school" | "from_school";
/** Who said so. "gps" is a guess (the bus stopped at the door); the rest are people. */
export type Marker = "driver" | "monitor" | "guardian";
const LEGS_OF: Record<string, Leg[]> = { round: ["to_school", "from_school"], to_school: ["to_school"], from_school: ["from_school"] };
const hhmm = (iso: string, tz: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "numeric", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

interface RouteRow {
  id: string; name: string; direction: string; is_academy: boolean; school_id: string;
  default_bus_id: string | null; default_driver_id: string | null; active: boolean;
}

/** Routes this driver works: theirs by default, or the bus their phone is paired to. */
export async function driverRoutes(dev: DriverDevice): Promise<RouteRow[]> {
  const { data } = await db().from("route").select("id, name, direction, is_academy, school_id, default_bus_id, default_driver_id, active").eq("active", true);
  return (data ?? []).filter((r) => r.default_driver_id === dev.driver_id || (!!dev.bus_id && r.default_bus_id === dev.bus_id));
}

/** Who rides a route's leg on a date (active memberships for that weekday, active students). */
async function riders(routeId: string, leg: Leg, date: string) {
  const dow = dowOf(date);
  const { data } = await db()
    .from("route_stop")
    .select("id, student_id, seq, days_of_week, stop_geog, student:student_id(name, status, home_geog)")
    .eq("route_id", routeId).eq("leg", leg).eq("active", true).order("seq");
  return (data ?? [])
    .filter((s) => (s.days_of_week ?? []).includes(dow))
    .map((s) => ({ ...s, student: s.student as unknown as { name: string; status: string; home_geog: string | null } | null }))
    .filter((s) => s.student?.status === "active");
}

/** Today's legs for this driver, with any run already started. */
export const today = async (dev: DriverDevice) => dayRuns(await driverRoutes(dev));

export async function dayRuns(routes: RouteRow[]) {
  const c = await company();
  const now = localNow(c.timezone);
  if (routes.length === 0) return { date: now.date, runs: [] };
  const supa = db();
  const ids = routes.map((r) => r.id);
  const [{ data: scheds }, { data: runs }, { data: schools }, isOff] = await Promise.all([
    supa.from("route_schedule").select("route_id, days_of_week, am_departure_time, pm_departure_time, active").in("route_id", ids).eq("active", true),
    supa.from("run").select("id, route_id, leg, status, started_at, ended_at").in("route_id", ids).eq("service_date", now.date),
    supa.from("school").select("id, name"),
    noService(now.date),
  ]);
  const schoolName = new Map((schools ?? []).map((s) => [s.id, s.name]));
  const out = [];
  for (const r of routes) {
    const sched = (scheds ?? []).find((s) => s.route_id === r.id);
    const goes = !!sched && (sched.days_of_week ?? []).includes(now.dow) && !isOff(r.school_id);
    for (const leg of LEGS_OF[r.direction] ?? []) {
      const run = (runs ?? []).find((x) => x.route_id === r.id && x.leg === leg);
      // A run on the road stays on the phone even if the office changes the day meanwhile
      if (!goes && !run) continue;
      const list = await riders(r.id, leg, now.date);
      out.push({
        route_id: r.id, route: r.name, leg, academy: r.is_academy, school: schoolName.get(r.school_id) ?? "",
        time: (leg === "to_school" ? sched?.am_departure_time : sched?.pm_departure_time)?.slice(0, 5) ?? null,
        students: list.length,
        run: run ? { id: run.id, status: run.status, started_at: run.started_at, ended_at: run.ended_at } : null,
      });
    }
  }
  out.sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99"));
  return { date: now.date, runs: out };
}

/** Routes a companion rides on. */
export async function monitorRoutes(monitorId: string): Promise<RouteRow[]> {
  const { data } = await db().from("route").select("id, name, direction, is_academy, school_id, default_bus_id, default_driver_id, active").eq("active", true).eq("default_monitor_id", monitorId);
  return data ?? [];
}

/** Start (or pick up again) today's run of a route leg, by its driver. */
export const startRun = async (dev: DriverDevice, routeId: string, leg: Leg) =>
  openRun((await driverRoutes(dev)).find((r) => r.id === routeId), leg, dev.driver_id, dev.bus_id);

/** The companion can start it too: without the driver's app there is a list and alerts, only no map. */
export const startAsMonitor = async (monitorId: string, routeId: string, leg: Leg) => {
  const route = (await monitorRoutes(monitorId)).find((r) => r.id === routeId);
  return openRun(route, leg, route?.default_driver_id ?? null, null);
};

async function openRun(route: RouteRow | undefined, leg: Leg, driverId: string | null, busId: string | null) {
  const c = await company();
  const now = localNow(c.timezone);
  if (!route || !(LEGS_OF[route.direction] ?? []).includes(leg)) return { error: "not_allowed" as const };
  const routeId = route.id;
  const supa = db();
  const { data: existing } = await supa.from("run").select("id, status").eq("route_id", routeId).eq("service_date", now.date).eq("leg", leg).maybeSingle();
  if (existing && ["boarding", "active"].includes(existing.status)) return { runId: existing.id as string };
  if (existing && existing.status === "completed") return { error: "done" as const };

  // The roster, with absences the parents reported applied up front.
  const list = await riders(routeId, leg, now.date);
  const { data: abs } = await supa.from("absence").select("id, student_id, shift").eq("service_date", now.date).in("student_id", list.map((s) => s.student_id));
  const shift = leg === "to_school" ? "am" : "pm";
  const stops = list.map((s, i) => {
    const a = (abs ?? []).find((x) => x.student_id === s.student_id && (x.shift === "both" || x.shift === shift));
    return { student_id: s.student_id, seq: i + 1, stop_geog: s.stop_geog ?? s.student?.home_geog ?? null, status: a ? "absent" : "pending", exception_id: a?.id ?? null };
  });
  // Run and children in one step: two phones pressing Start get the same run, with its list.
  const { data: opened, error } = await supa.rpc("open_run", {
    p_run: { route_id: routeId, bus_id: busId ?? route.default_bus_id, driver_id: driverId, service_date: now.date, leg, status: leg === "from_school" ? "boarding" : "active" },
    p_stops: stops,
  }).single<{ run_id: string; made: boolean }>();
  if (error) throw new Error(error.message);
  const runId = opened.run_id;
  if (!opened.made) return { runId };
  if (leg === "to_school") {
    await alert("run_started", {
      runId, studentIds: stops.filter((s) => s.status === "pending").map((s) => s.student_id),
      text: (n, tx) => ({ title: tx("El bus salió", "The bus left"), body: tx(`${route.name}: te avisamos cuando esté cerca de casa de ${n}.`, `${route.name}: we'll tell you when it's near ${n}'s home.`) }),
    });
  }
  return { runId };
}

/** A run of this driver's, from today. */
export async function ownRun(dev: DriverDevice, runId: string) {
  const c = await company();
  const { data: run } = await db().from("run").select("id, route_id, bus_id, driver_id, service_date, leg, status, started_at, ended_at").eq("id", runId).maybeSingle();
  if (!run || run.service_date !== localNow(c.timezone).date) return null;
  const mine = run.driver_id === dev.driver_id || (await driverRoutes(dev)).some((r) => r.id === run.route_id);
  return mine ? { run, company: c } : null;
}

/** Everything the driver's screen shows for one run — only this run's children. */
export async function runDetail(runId: string) {
  const supa = db();
  const { data: run } = await supa.from("run").select("id, route_id, bus_id, leg, status, started_at, ended_at, route:route_id(name, school_id)").eq("id", runId).single();
  const route = run!.route as unknown as { name: string; school_id: string };
  const [{ data: stops }, { data: school }, schoolPos, { data: incidents }, { data: bus }] = await Promise.all([
    supa.from("run_stop").select("id, student_id, seq, status, boarded_at, dropped_at, marked_by, closest_distance_m, student:student_id(name, photo_url, care_notes, home_address)").eq("run_id", runId).order("seq"),
    supa.from("school").select("name, address").eq("id", route.school_id).maybeSingle(),
    coords("school_geo", [route.school_id]),
    supa.from("incident").select("id, kind, note, created_at").eq("run_id", runId).order("created_at"),
    run!.bus_id ? supa.from("bus").select("plate").eq("id", run!.bus_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const pos = await coords("run_stop_geo", (stops ?? []).map((s) => s.id));
  return {
    id: run!.id, leg: run!.leg as Leg, status: run!.status, started_at: run!.started_at, ended_at: run!.ended_at,
    route: route.name, plate: bus?.plate ?? null,
    school: { name: school?.name ?? "", address: school?.address ?? null, ...(schoolPos.get(route.school_id) ?? {}) },
    stops: (stops ?? []).map((s) => {
      const st = s.student as unknown as { name: string; photo_url: string | null; care_notes: string | null; home_address: string | null };
      return {
        student_id: s.student_id, seq: s.seq, status: s.status, name: st.name, photo_url: st.photo_url,
        care_notes: st.care_notes, address: st.home_address, boarded_at: s.boarded_at, dropped_at: s.dropped_at,
        marked_by: s.marked_by, ...(pos.get(s.id) ?? { lat: null, lng: null }),
      };
    }),
    incidents: incidents ?? [],
  };
}

/** The school muster (going-home legs): who got on. Everyone else is marked "didn't board". */
export async function board(runId: string, present: string[], tz: string, routeName: string, by: Marker = "driver") {
  const supa = db();
  const at = new Date().toISOString();
  const { data: stops } = await supa.from("run_stop").select("id, student_id, status").eq("run_id", runId);
  const on = (stops ?? []).filter((s) => s.status === "pending" && present.includes(s.student_id));
  const missed = (stops ?? []).filter((s) => s.status === "pending" && !present.includes(s.student_id));
  if (on.length) await supa.from("run_stop").update({ status: "onboard", boarded_at: at, marked_by: by }).in("id", on.map((s) => s.id)).eq("status", "pending");
  if (missed.length) await supa.from("run_stop").update({ status: "no_show", marked_by: by }).in("id", missed.map((s) => s.id)).eq("status", "pending");
  await supa.from("run").update({ status: "active" }).eq("id", runId);
  await alert("child_boarded", {
    runId, studentIds: on.map((s) => s.student_id),
    text: (n, tx) => ({ title: tx(`${n} subió al bus`, `${n} got on the bus`), body: tx(`Subió en el colegio a las ${hhmm(at, tz)} (${routeName}). Te avisamos cuando esté cerca de casa.`, `Got on at school at ${hhmm(at, tz)} (${routeName}). We'll tell you when it's near home.`) }),
  });
  await alert("child_missed", {
    runId, studentIds: missed.map((s) => s.student_id),
    text: (n, tx) => ({ title: tx(`${n} no subió al bus`, `${n} didn't get on the bus`), body: tx(`${n} no estaba a la salida del colegio (${routeName}). Si ya pasaste a recoger a ${n}, no hace falta hacer nada.`, `${n} wasn't at the school exit (${routeName}). If you already picked up ${n}, there's nothing to do.`) }),
  });
}

/**
 * One-tap actions on a stop, by the driver or the companion.
 *   done     got on (to school) / got off at home (from school)
 *   board    got on at school, before or after the bus left
 *   no_show, skip, undo
 * A person's word replaces the GPS's guess, and saying the same thing twice (two
 * people, or a phone resending after a dead zone) changes nothing and alerts no one.
 */
export async function stopAction(runId: string, leg: Leg, studentId: string, action: string, tz: string, by: Marker = "driver", when_?: unknown) {
  const supa = db();
  const { data: s } = await supa.from("run_stop").select("id, status, boarded_at, dropped_at, marked_by").eq("run_id", runId).eq("student_id", studentId).maybeSingle();
  if (!s) return false;
  // A tap made without signal arrives later with the time it was made (at most 12 h ago)
  const t = Number(when_);
  const at = new Date(t && t <= Date.now() && t > Date.now() - 12 * 3600_000 ? t : Date.now()).toISOString();
  const byPerson = !!s.marked_by && s.marked_by !== "gps";
  const set = async (patch: Record<string, unknown>) => { const { error } = await supa.from("run_stop").update(patch).eq("id", s.id); if (error) throw new Error(error.message); };

  if (action === "no_show" || action === "skip") {
    const status = action === "skip" ? "skipped" : "no_show";
    if (s.status === status && byPerson) return true;
    // "Couldn't leave them at home" means the child is still on the bus: keep when they got on.
    await set({ status, marked_by: by, ...(leg === "to_school" ? { boarded_at: null } : { dropped_at: null }) });
    if (action === "no_show") {
      const neverOn = leg === "from_school" && !s.boarded_at;
      await alert("child_missed", {
        runId, studentIds: [studentId],
        text: (n, tx) => leg === "to_school"
          ? { title: tx(`${n} no salió al bus`, `${n} didn't come out to the bus`), body: tx(`El bus pasó por casa a las ${hhmm(at, tz)} y ${n} no salió. El bus siguió su ruta.`, `The bus passed by at ${hhmm(at, tz)} and ${n} didn't come out. The bus went on.`) }
          : neverOn
            ? { title: tx(`${n} no subió al bus`, `${n} didn't get on the bus`), body: tx(`${n} no estaba a la salida del colegio. Si ya pasaste a recoger a ${n}, no hace falta hacer nada.`, `${n} wasn't at the school exit. If you already picked up ${n}, there's nothing to do.`) }
            : { title: tx(`Entrega pendiente de ${n}`, `Drop-off pending for ${n}`), body: tx(`El conductor no pudo dejar a ${n} en casa. La empresa te llamará.`, `The driver couldn't drop off ${n} at home. The company will call you.`) },
      });
    }
  } else if (action === "board" || (action === "done" && leg === "to_school")) {
    if (s.status === "onboard" && byPerson) return true;
    const when = s.status === "onboard" && s.boarded_at ? s.boarded_at : at;
    await set({ status: "onboard", boarded_at: when, dropped_at: null, marked_by: by });
    await alert("child_boarded", {
      runId, studentIds: [studentId],
      text: (n, tx) => ({ title: tx(`${n} subió al bus`, `${n} got on the bus`), body: leg === "to_school" ? tx(`Recogimos a ${n} a las ${hhmm(when, tz)}.`, `We picked up ${n} at ${hhmm(when, tz)}.`) : tx(`Subió en el colegio a las ${hhmm(when, tz)}. Te avisamos cuando esté cerca de casa.`, `Got on at school at ${hhmm(when, tz)}. We'll tell you when it's near home.`) }),
    });
  } else if (action === "done") {
    if (s.status === "dropped" && byPerson) return true;
    const when = s.status === "dropped" && s.dropped_at ? s.dropped_at : at;
    await set({ status: "dropped", dropped_at: when, marked_by: by });
    await alert("child_dropped", { runId, studentIds: [studentId], text: (n, tx) => ({ title: tx(`${n} llegó a casa`, `${n} got home`), body: tx(`${n} bajó del bus a las ${hhmm(when, tz)}.`, `${n} got off the bus at ${hhmm(when, tz)}.`) }) });
  } else if (action === "undo") {
    const back = leg === "from_school" && s.boarded_at && s.status !== "onboard" ? "onboard" : "pending";
    // The arrival latch stays: after a person corrects the GPS, the GPS doesn't mark this child again.
    await set({ status: back, marked_by: back === "onboard" ? by : null, arrival_since: null, ...(back === "pending" ? { boarded_at: null } : {}), dropped_at: null });
    await supa.from("geofence_event").upsert({ run_id: runId, student_id: studentId, kind: "arrival_enter", at }, { onConflict: "run_id,student_id,kind", ignoreDuplicates: true });
  } else return false;
  return true;
}

/**
 * End a run, and close the loop with every family. Only a person's word counts as
 * "got on" or "got home"; the GPS alone never does:
 *  - to school, confirmed on the bus            → "llegó al colegio"
 *  - to school, only the GPS                    → "the bus arrived; nobody confirmed"
 *  - to school, never marked                    → the family and the office are told
 *  - going home, still on the bus / never marked→ the family is asked to check, the office gets an incident
 *  - going home, only the GPS says they got off → the office sees the names; the family was asked at the door
 */
export async function endRun(
  run: { id: string; bus_id: string | null; route_id: string; leg: string },
  driverId: string | null, c: Company,
) {
  const supa = db();
  const at = new Date().toISOString();
  // Only the call that really ends it goes on (a resent "end" would alert twice).
  const { data: mine } = await supa.from("run").update({ status: "completed", ended_at: at }).eq("id", run.id).in("status", ["boarding", "active", "planned"]).select("id");
  if (!mine?.length) return { unconfirmed: [] as string[] };
  if (run.bus_id) await supa.from("bus_position").update({ on_run: false }).eq("bus_id", run.bus_id).eq("run_id", run.id);

  const { data: rows } = await supa.from("run_stop").select("student_id, status, marked_by, boarded_at, student:student_id(name)").eq("run_id", run.id);
  const stops = (rows ?? []).map((s) => ({ ...s, name: (s.student as unknown as { name: string } | null)?.name ?? "" }));
  const { data: route } = await supa.from("route").select("name, school:school_id(name)").eq("id", run.route_id).single();
  const schoolName = (route?.school as unknown as { name: string } | null)?.name ?? null;
  const routeName = route?.name ?? "";
  const call = (tx: Tx) => (c.contact ? tx(` llama a ${c.name}: ${c.contact}.`, ` call ${c.name}: ${c.contact}.`) : tx(` llama a ${c.name}.`, ` call ${c.name}.`));
  const ids = (l: typeof stops) => l.map((s) => s.student_id);
  const never = stops.filter((s) => s.status === "pending" || s.status === "approaching");
  const onboard = stops.filter((s) => s.status === "onboard");
  const notes: string[] = [];
  const office = makeTx((await companyLang()) ?? "es");   // notes stay written: in the office's language
  const list = (l: typeof stops) => l.map((s) => s.name).filter(Boolean).join(", ");

  if (run.leg === "to_school") {
    const sure = onboard.filter((s) => s.marked_by !== "gps"), guess = onboard.filter((s) => s.marked_by === "gps");
    if (sure.length) await alert("child_dropped", {
      runId: run.id, studentIds: ids(sure),
      text: (n, tx) => ({ title: tx(`${n} llegó al colegio`, `${n} got to school`), body: tx(`El bus llegó a ${schoolName ?? tx("el colegio", "the school")} a las ${hhmm(at, c.timezone)} (${routeName}).`, `The bus got to ${schoolName ?? tx("el colegio", "the school")} at ${hhmm(at, c.timezone)} (${routeName}).`) }),
    });
    if (guess.length) await alert("child_dropped", {
      runId: run.id, studentIds: ids(guess),
      text: (n, tx) => ({ title: tx("El bus llegó al colegio", "The bus got to school"), body: tx(`Llegó a ${schoolName ?? tx("el colegio", "the school")} a las ${hhmm(at, c.timezone)}. El bus paró en casa de ${n}, pero nadie confirmó que subió. Si tienes dudas,${call(tx)}`, `It got to ${schoolName ?? tx("el colegio", "the school")} at ${hhmm(at, c.timezone)}. The bus stopped at ${n}'s home, but nobody confirmed they got on. If in doubt,${call(tx)}`) }),
    });
    if (never.length) {
      await alert("child_missed", {
        runId: run.id, studentIds: ids(never),
        text: (n, tx) => ({ title: tx(`No registramos a ${n} en el bus`, `We didn't record ${n} on the bus`), body: tx(`El recorrido terminó a las ${hhmm(at, c.timezone)} sin marcar si ${n} subió. Si salió a tomar el bus,${call(tx)}`, `The run ended at ${hhmm(at, c.timezone)} with no mark of whether ${n} got on. If they went out to take the bus,${call(tx)}`) }),
      });
      notes.push(office(`Recorrido terminado sin marcar si subieron: ${list(never)}.`, `Run ended with no mark of whether they got on: ${list(never)}.`));
    }
  } else {
    // "Couldn't leave them" and "skipped" got on and never got off: still on the bus.
    const kept = stops.filter((s) => (s.status === "no_show" || s.status === "skipped") && s.boarded_at);
    const open = [...onboard, ...never, ...kept];
    if (open.length) {
      await alert("incident", {
        runId: run.id, studentIds: ids(open),
        text: (n, tx) => ({ title: tx(`Confirma que ${n} llegó a casa`, `Confirm that ${n} got home`), body: tx(`El recorrido terminó a las ${hhmm(at, c.timezone)} sin marcar que ${n} bajó del bus. Si no llegó,${call(tx)}`, `The run ended at ${hhmm(at, c.timezone)} with no mark that ${n} got off the bus. If they aren't home,${call(tx)}`) }),
      });
      notes.push(office(`Recorrido terminado sin confirmar la entrega de: ${list(open)}. Llama a las familias.`, `Run ended without confirming the drop-off of: ${list(open)}. Call the families.`));
    }
    const guess = stops.filter((s) => s.status === "dropped" && s.marked_by === "gps");
    if (guess.length) notes.push(office(`Entregados solo según el GPS, nadie lo confirmó: ${list(guess)}.`, `Dropped off by GPS only, nobody confirmed it: ${list(guess)}.`));
  }
  if (notes.length) await supa.from("incident").insert({ run_id: run.id, driver_id: driverId, kind: "other", note: notes.join(" ") });
  return { unconfirmed: notes };
}

/** The family answers "did they get home?" It's the best witness there is. */
export async function familyConfirm(runId: string, studentId: string, arrived: boolean, c: Company) {
  const supa = db();
  const { data: s } = await supa.from("run_stop").select("id, status, boarded_at, dropped_at, marked_by, student:student_id(name), run:run_id(leg, service_date, driver_id)").eq("run_id", runId).eq("student_id", studentId).maybeSingle();
  const run = s?.run as unknown as { leg: string; service_date: string; driver_id: string | null } | undefined;
  if (!s || !run || run.leg !== "from_school" || run.service_date !== localNow(c.timezone).date) return false;
  if (arrived) {
    if (s.status === "dropped" && s.marked_by !== "gps") return true;
    // "Couldn't leave them" counts too: the bus may have brought the child back later
    if (!["dropped", "onboard", "pending", "approaching"].includes(s.status) && !s.boarded_at) return false;
    await supa.from("run_stop").update({ status: "dropped", dropped_at: s.dropped_at ?? new Date().toISOString(), marked_by: "guardian" }).eq("id", s.id);
    return true;
  }
  const name = (s.student as unknown as { name: string } | null)?.name ?? "";
  if (s.status === "dropped") await supa.from("run_stop").update({ status: "onboard", dropped_at: null, marked_by: "guardian" }).eq("id", s.id);
  const note = makeTx((await companyLang()) ?? "es")(`La familia dice que ${name} NO ha llegado a casa. Llama ahora.`, `The family says ${name} is NOT home. Call now.`);
  const { data: dup } = await supa.from("incident").select("id").eq("run_id", runId).eq("note", note).is("resolved_at", null).limit(1);
  if (!dup?.length) await supa.from("incident").insert({ run_id: runId, driver_id: run.driver_id, kind: "other", note });
  return true;
}

// ── The engine ─────────────────────────────────────────────────────────────

export interface Fix { lat: number; lng: number; at: number; speed?: number | null; heading?: number | null; accuracy?: number | null }

/** km/h used for "minutes away": the bus's own speed when moving, else a city average. */
const etaSpeed = (kmh: number | null | undefined) => Math.min(60, Math.max(12, kmh && kmh > 8 ? kmh : 22));

/**
 * Positions from the phone (in order; a batch after a dead zone too). Stores the
 * trail and the bus's latest position, then checks each waiting stop: near enough
 * → "approaching" alert once; within the arrival radius for the dwell time → picked
 * up / dropped off, once (geofence_event is the latch).
 */
export async function ingest(run: { id: string; leg: string; bus_id: string | null; status: string }, fixes: Fix[], c: Company) {
  const supa = db();
  // A phone with its clock ahead would freeze the bus in the future: never later than now.
  const nowMs = Date.now();
  const pts = fixes.filter((f) => Number.isFinite(f.at)).map((f) => ({ ...f, at: Math.min(f.at, nowMs) })).sort((a, b) => a.at - b.at).slice(-500);
  if (pts.length === 0) return { changed: [] as string[] };
  const kmh = (f: Fix) => (typeof f.speed === "number" && f.speed >= 0 ? f.speed * 3.6 : null);

  // Trail + live position
  const { data: last } = await supa.from("route_point").select("seq").eq("run_id", run.id).order("seq", { ascending: false }).limit(1).maybeSingle();
  let seq = last?.seq ?? 0;
  await supa.from("route_point").insert(pts.map((p) => ({ run_id: run.id, seq: ++seq, geog: wkt(p), speed: kmh(p), at: new Date(p.at).toISOString() })));
  const latest = pts[pts.length - 1];
  if (run.bus_id) {
    const { data: cur } = await supa.from("bus_position").select("updated_at").eq("bus_id", run.bus_id).maybeSingle();
    if (!cur || new Date(cur.updated_at).getTime() <= latest.at) {
      await supa.from("bus_position").upsert({
        bus_id: run.bus_id, geog: wkt(latest), heading: latest.heading ?? null, speed: kmh(latest),
        on_run: true, run_id: run.id, updated_at: new Date(latest.at).toISOString(),
      });
    }
  }
  if (run.status !== "active") return { changed: [] };

  // Stops still waiting for the bus. A child a person marked is no longer the GPS's business.
  const waiting = run.leg === "to_school" ? ["pending", "approaching"] : ["onboard"];
  const { data: stops } = await supa.from("run_stop")
    .select("id, student_id, seq, status, approach_notified_at, arrival_since, closest_distance_m")
    .eq("run_id", run.id).in("status", waiting).order("seq");
  if (!stops?.length) return { changed: [] };
  const pos = await coords("run_stop_geo", stops.map((s) => s.id));
  // "Bus is near" goes to the next home in the route's order only: a later home can
  // be close in a straight line while the bus still has other children to pick up first.
  const nextId = stops.find((s) => pos.has(s.id))?.id;
  const { data: rname } = await supa.from("run").select("route:route_id(name)").eq("id", run.id).single();
  const routeName = (rname?.route as unknown as { name: string } | null)?.name ?? "";
  const changed: string[] = [];
  const now = Date.now();

  for (const s of stops) {
    const home = pos.get(s.id);
    if (!home) continue;
    let closest = s.closest_distance_m == null ? Infinity : Number(s.closest_distance_m);
    let since = s.arrival_since ? new Date(s.arrival_since).getTime() : null;
    let approached = !!s.approach_notified_at;
    let arrivedAt: Fix | null = null;
    let approachFix: { f: Fix; min: number } | null = null;

    for (const f of pts) {
      if (typeof f.accuracy === "number" && f.accuracy > 150) continue;   // could be anywhere
      const d = metres(f, home);
      closest = Math.min(closest, d);
      const etaMin = d / (etaSpeed(kmh(f)) / 3.6) / 60;
      const fresh = now - f.at <= c.position_stale_s * 1000;
      if (!approached && fresh && s.id === nextId && (d <= c.approach_radius_m || etaMin <= c.approach_eta_min) && d > c.arrival_radius_m) {
        approached = true;
        approachFix = { f, min: Math.max(1, Math.round(etaMin)) };
      }
      if (d <= c.arrival_radius_m) {
        since ??= f.at;
        if (f.at - since >= c.arrival_dwell_s * 1000) { arrivedAt = f; break; }
      } else if (d > c.arrival_radius_m * 2) {
        since = null;
      }
    }

    const patch: Record<string, unknown> = { closest_distance_m: Number.isFinite(closest) ? Math.round(closest) : null, arrival_since: since ? new Date(since).toISOString() : null };

    let tell: (() => Promise<unknown>) | null = null;
    const latch = async (kind: string, f: Fix) => (await supa.from("geofence_event")
      .upsert({ run_id: run.id, student_id: s.student_id, kind, geog: wkt(f), distance_m: Math.round(metres(f, home)), at: new Date(f.at).toISOString() },
        { onConflict: "run_id,student_id,kind", ignoreDuplicates: true })
      .select("id")).data?.length;

    if (approachFix && !arrivedAt && (await latch("approach_enter", approachFix.f))) {
      patch.approach_notified_at = new Date().toISOString();
      if (run.leg === "to_school") patch.status = "approaching";
      const min = approachFix.min;
      tell = () => alert("bus_approaching", {
        runId: run.id, studentIds: [s.student_id],
        text: (n, tx) => run.leg === "to_school"
          ? { title: tx("El bus está cerca", "The bus is near"), body: tx(`Llega por ${n} en unos ${min} min: es hora de salir a la puerta.`, `It's coming for ${n} in about ${min} min: time to go to the door.`) }
          : { title: tx(`${n} está por llegar`, `${n} is almost there`), body: tx(`El bus llega a casa en unos ${min} min.`, `The bus gets home in about ${min} min.`) },
      });
    }

    if (arrivedAt && (await latch("arrival_enter", arrivedAt))) {
      const at = new Date(arrivedAt.at).toISOString();
      Object.assign(patch, run.leg === "to_school"
        ? { status: "onboard", boarded_at: at, boarded_geog: wkt(arrivedAt), marked_by: "gps", approach_notified_at: s.approach_notified_at ?? new Date().toISOString() }
        : { status: "dropped", dropped_at: at, dropped_geog: wkt(arrivedAt), marked_by: "gps" });
      // The GPS knows where the bus stopped, not who got on or off: say exactly that.
      const call = (tx: Tx) => (c.contact ? tx(`llama a ${c.name}: ${c.contact}`, `call ${c.name}: ${c.contact}`) : tx(`llama a ${c.name}`, `call ${c.name}`));
      tell = () => alert(run.leg === "to_school" ? "child_boarded" : "child_dropped", {
        runId: run.id, studentIds: [s.student_id],
        text: (n, tx) => run.leg === "to_school"
          ? { title: tx("El bus paró en tu casa", "The bus stopped at your home"), body: tx(`Paró a las ${hhmm(at, c.timezone)} por ${n} (${routeName}). Te avisamos cuando confirmen que subió.`, `It stopped at ${hhmm(at, c.timezone)} for ${n} (${routeName}). We'll tell you when someone confirms they got on.`) }
          : { title: tx("El bus paró en tu casa", "The bus stopped at your home"), body: tx(`Paró a las ${hhmm(at, c.timezone)} para dejar a ${n}. Si ${n} no está contigo, ${call(tx)}.`, `It stopped at ${hhmm(at, c.timezone)} to drop off ${n}. If ${n} isn't with you, ${call(tx)}.`) },
      });
    }
    // Someone may have marked this child while we were measuring: their word stands.
    const { data: saved } = await supa.from("run_stop").update(patch).eq("id", s.id).eq("status", s.status).select("id");
    if (saved?.length && tell) { await tell(); changed.push(s.student_id); }
  }
  return { changed };
}

export { firstName };
