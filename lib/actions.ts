"use server";

/* Admin actions for the dashboard. Every one checks for a signed-in admin first,
   then writes with the server's service key. Errors throw: the dashboard's error
   page shows them in plain words with a "Try again" button. */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth";

// ── form helpers ───────────────────────────────────────────────────────────

function s(fd: FormData, key: string): string | null {
  const v = fd.get(key);
  const str = typeof v === "string" ? v.trim() : "";
  return str === "" ? null : str;
}
function n(fd: FormData, key: string): number | null {
  const v = s(fd, key);
  if (v === null) return null;
  const num = Number(v);
  return Number.isFinite(num) ? num : null;
}
const on = (fd: FormData, key: string) => fd.get(key) === "on";
const days = (fd: FormData, key = "days") =>
  fd.getAll(key).map(Number).filter((d) => d >= 0 && d <= 6).sort();

/** A map pin as PostGIS text, or null when no pin was set. */
function point(fd: FormData, prefix: string): string | null {
  const lat = n(fd, `${prefix}_lat`), lng = n(fd, `${prefix}_lng`);
  if (lat === null || lng === null) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return `SRID=4326;POINT(${lng} ${lat})`;
}

function check(error: { message: string } | null, what: string) {
  if (error) throw new Error(`Couldn't ${what}: ${error.message}`);
}

// ── Schools ────────────────────────────────────────────────────────────────

export async function saveSchool(fd: FormData) {
  await requireUser();
  const supa = createAdminClient();
  const id = s(fd, "id");
  const row = { name: s(fd, "name") ?? "School", address: s(fd, "address"), contact: s(fd, "contact"), geog: point(fd, "loc") };
  const { error } = id ? await supa.from("school").update(row).eq("id", id) : await supa.from("school").insert(row);
  check(error, "save the school");
  revalidatePath("/dashboard/schools");
}

// ── Buses, drivers, monitors ───────────────────────────────────────────────

export async function createBus(fd: FormData) {
  await requireUser();
  const plate = s(fd, "plate");
  if (!plate) return;
  const { error } = await createAdminClient().from("bus").insert({
    plate: plate.toUpperCase(),
    make: s(fd, "make"),
    model: s(fd, "model"),
    color: s(fd, "color"),
    capacity: n(fd, "capacity"),
    current_driver_id: s(fd, "driver_id"),
  });
  check(error, "add the bus");
  revalidatePath("/dashboard/fleet");
}

export async function setBusDriver(fd: FormData) {
  await requireUser();
  const id = s(fd, "id");
  if (!id) return;
  const { error } = await createAdminClient().from("bus").update({ current_driver_id: s(fd, "driver_id") }).eq("id", id);
  check(error, "change the driver");
  revalidatePath("/dashboard/fleet");
}

export async function createPerson(fd: FormData) {
  await requireUser();
  const kind = s(fd, "kind") === "monitor" ? "monitor" : "driver";
  const name = s(fd, "name");
  if (!name) return;
  const row: Record<string, string | null> = kind === "driver"
    ? { name, licence_no: s(fd, "licence_no"), phone: s(fd, "phone") }
    : { name, phone: s(fd, "phone") };
  const { error } = await createAdminClient().from(kind).insert(row);
  check(error, `add the ${kind}`);
  revalidatePath("/dashboard/fleet");
}

/** Suspend or reactivate a bus, driver or monitor. */
export async function toggleStatus(fd: FormData) {
  await requireUser();
  const table = s(fd, "table");
  const id = s(fd, "id");
  if (!id || !table || !["bus", "driver", "monitor"].includes(table)) return;
  const next = s(fd, "status") === "active" ? "suspended" : "active";
  const { error } = await createAdminClient().from(table).update({ status: next }).eq("id", id);
  check(error, "change the status");
  revalidatePath("/dashboard/fleet");
}

// ── Students & guardians ───────────────────────────────────────────────────

export async function saveStudent(fd: FormData) {
  await requireUser();
  const supa = createAdminClient();
  const id = s(fd, "id");
  const row = {
    name: s(fd, "name") ?? "Student",
    school_id: s(fd, "school_id"),
    grade: s(fd, "grade"),
    classroom: s(fd, "classroom"),
    home_address: s(fd, "home_address"),
    home_geog: point(fd, "home"),
    care_notes: s(fd, "care_notes"),
  };
  if (id) {
    const { error } = await supa.from("student").update(row).eq("id", id);
    check(error, "save the student");
    revalidatePath(`/dashboard/students/${id}`);
    revalidatePath("/dashboard/students");
    return;
  }
  const { data, error } = await supa.from("student").insert({ ...row, enrolled_at: new Date().toISOString().slice(0, 10) }).select("id").single();
  check(error, "add the student");
  revalidatePath("/dashboard/students");
  redirect(`/dashboard/students/${data!.id}?new=1`);
}

export async function setStudentActive(fd: FormData) {
  await requireUser();
  const id = s(fd, "id");
  if (!id) return;
  const active = s(fd, "active") === "1";
  const today = new Date().toISOString().slice(0, 10);
  const { error } = await createAdminClient()
    .from("student")
    .update(active ? { status: "active", unenrolled_at: null } : { status: "inactive", unenrolled_at: today })
    .eq("id", id);
  check(error, "change the student's status");
  revalidatePath(`/dashboard/students/${id}`);
  revalidatePath("/dashboard/students");
}

export async function addGuardian(fd: FormData) {
  await requireUser();
  const supa = createAdminClient();
  const studentId = s(fd, "student_id");
  const name = s(fd, "name");
  if (!studentId || !name) return;
  const relationship = s(fd, "relationship");
  const { data: g, error } = await supa
    .from("guardian")
    .insert({ name, phone: s(fd, "phone"), email: s(fd, "email")?.toLowerCase() ?? null, relationship })
    .select("id")
    .single();
  check(error, "add the guardian");
  const { count } = await supa.from("student_guardian").select("*", { count: "exact", head: true }).eq("student_id", studentId);
  const { error: e2 } = await supa.from("student_guardian").insert({
    student_id: studentId,
    guardian_id: g!.id,
    relationship,
    is_primary: (count ?? 0) === 0,
    notify: true,
    can_authorize_pickup: on(fd, "can_authorize_pickup"),
  });
  check(e2, "link the guardian");
  revalidatePath(`/dashboard/students/${studentId}`);
}

export async function updateGuardianLink(fd: FormData) {
  await requireUser();
  const studentId = s(fd, "student_id"), guardianId = s(fd, "guardian_id");
  const field = s(fd, "field");
  if (!studentId || !guardianId || !field || !["notify", "can_authorize_pickup", "is_primary"].includes(field)) return;
  const supa = createAdminClient();
  const value = s(fd, "value") === "1";
  if (field === "is_primary" && value) {
    await supa.from("student_guardian").update({ is_primary: false }).eq("student_id", studentId);
  }
  const { error } = await supa.from("student_guardian").update({ [field]: value }).eq("student_id", studentId).eq("guardian_id", guardianId);
  check(error, "update the guardian");
  revalidatePath(`/dashboard/students/${studentId}`);
}

export async function removeGuardian(fd: FormData) {
  await requireUser();
  const studentId = s(fd, "student_id"), guardianId = s(fd, "guardian_id");
  if (!studentId || !guardianId) return;
  const supa = createAdminClient();
  const { error } = await supa.from("student_guardian").delete().eq("student_id", studentId).eq("guardian_id", guardianId);
  check(error, "remove the guardian");
  // A guardian with no children left and no app account is just a leftover: tidy it up.
  const { count } = await supa.from("student_guardian").select("*", { count: "exact", head: true }).eq("guardian_id", guardianId);
  if ((count ?? 0) === 0) await supa.from("guardian").delete().eq("id", guardianId).is("auth_user_id", null);
  revalidatePath(`/dashboard/students/${studentId}`);
}

// ── Routes ─────────────────────────────────────────────────────────────────

export async function saveRoute(fd: FormData) {
  await requireUser();
  const supa = createAdminClient();
  const id = s(fd, "id");
  const direction = s(fd, "direction");
  const row = {
    name: s(fd, "name") ?? "Route",
    school_id: s(fd, "school_id"),
    ...(direction && ["to_school", "from_school", "round"].includes(direction) ? { direction } : {}),
    is_academy: on(fd, "is_academy"),
    default_bus_id: s(fd, "bus_id"),
    default_driver_id: s(fd, "driver_id"),
    default_monitor_id: s(fd, "monitor_id"),
  };
  const schedule = {
    days_of_week: days(fd),
    am_departure_time: s(fd, "am_time"),
    pm_departure_time: s(fd, "pm_time"),
  };
  let routeId = id;
  if (id) {
    const { error } = await supa.from("route").update(row).eq("id", id);
    check(error, "save the route");
  } else {
    const { data, error } = await supa.from("route").insert({ direction: "round", ...row }).select("id").single();
    check(error, "add the route");
    routeId = data!.id;
  }
  const { data: sched } = await supa.from("route_schedule").select("id").eq("route_id", routeId!).limit(1).maybeSingle();
  const { error: e2 } = sched
    ? await supa.from("route_schedule").update(schedule).eq("id", sched.id)
    : await supa.from("route_schedule").insert({ route_id: routeId, ...schedule });
  check(e2, "save the schedule");
  revalidatePath("/dashboard/routes");
  if (id) {
    revalidatePath(`/dashboard/routes/${id}`);
    return;
  }
  redirect(`/dashboard/routes/${routeId}?new=1`);
}

export async function setRouteActive(fd: FormData) {
  await requireUser();
  const id = s(fd, "id");
  if (!id) return;
  const { error } = await createAdminClient().from("route").update({ active: s(fd, "active") === "1" }).eq("id", id);
  check(error, "change the route");
  revalidatePath("/dashboard/routes");
  revalidatePath(`/dashboard/routes/${id}`);
}

/** Put a student on a route, on one leg or (for round routes) both, on the chosen days. */
export async function addRouteStop(fd: FormData) {
  await requireUser();
  const supa = createAdminClient();
  const routeId = s(fd, "route_id"), studentId = s(fd, "student_id");
  if (!routeId || !studentId) return;
  const legs = fd.getAll("leg").map(String).filter((l) => l === "to_school" || l === "from_school");
  const dow = days(fd);
  for (const leg of legs) {
    const { data: last } = await supa
      .from("route_stop").select("seq").eq("route_id", routeId).eq("leg", leg)
      .order("seq", { ascending: false }).limit(1).maybeSingle();
    const { error } = await supa.from("route_stop").upsert(
      { route_id: routeId, student_id: studentId, leg, days_of_week: dow.length ? dow : [1, 2, 3, 4, 5], seq: (last?.seq ?? 0) + 1, active: true },
      { onConflict: "route_id,student_id,leg" }
    );
    check(error, "add the student to the route");
  }
  revalidatePath(`/dashboard/routes/${routeId}`);
  revalidatePath(`/dashboard/students/${studentId}`);
}

export async function removeRouteStop(fd: FormData) {
  await requireUser();
  const id = s(fd, "id"), routeId = s(fd, "route_id");
  if (!id) return;
  const { error } = await createAdminClient().from("route_stop").delete().eq("id", id);
  check(error, "remove the stop");
  revalidatePath(`/dashboard/routes/${routeId}`);
}

export async function setStopDays(fd: FormData) {
  await requireUser();
  const id = s(fd, "id"), routeId = s(fd, "route_id");
  if (!id) return;
  const dow = days(fd);
  const { error } = await createAdminClient().from("route_stop").update({ days_of_week: dow.length ? dow : [1, 2, 3, 4, 5] }).eq("id", id);
  check(error, "change the days");
  revalidatePath(`/dashboard/routes/${routeId}`);
}

/** Move a stop one place earlier or later in its leg (renumbers the leg 1..n). */
export async function moveRouteStop(fd: FormData) {
  await requireUser();
  const supa = createAdminClient();
  const id = s(fd, "id"), routeId = s(fd, "route_id"), dir = s(fd, "dir");
  if (!id || !routeId) return;
  const { data: me } = await supa.from("route_stop").select("leg").eq("id", id).single();
  if (!me) return;
  const { data: stops } = await supa
    .from("route_stop").select("id, seq").eq("route_id", routeId).eq("leg", me.leg).order("seq").order("id");
  const list = (stops ?? []).map((x) => x.id);
  const i = list.indexOf(id);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  for (let k = 0; k < list.length; k++) {
    const { error } = await supa.from("route_stop").update({ seq: k + 1 }).eq("id", list[k]);
    check(error, "reorder the stops");
  }
  revalidatePath(`/dashboard/routes/${routeId}`);
}

// ── Company settings ───────────────────────────────────────────────────────

export async function updateCompany(fd: FormData) {
  await requireUser();
  const { error } = await createAdminClient()
    .from("company")
    .update({
      name: s(fd, "name") ?? "My Transport Company",
      contact: s(fd, "contact"),
      timezone: s(fd, "timezone") ?? "America/Guayaquil",
      approach_radius_m: n(fd, "approach_radius_m") ?? 800,
      approach_eta_min: n(fd, "approach_eta_min") ?? 5,
      arrival_radius_m: n(fd, "arrival_radius_m") ?? 60,
      arrival_dwell_s: n(fd, "arrival_dwell_s") ?? 15,
      position_stale_s: n(fd, "position_stale_s") ?? 120,
      notify_on_approach: on(fd, "notify_on_approach"),
      notify_on_board: on(fd, "notify_on_board"),
      notify_on_drop: on(fd, "notify_on_drop"),
      notify_on_run_start: on(fd, "notify_on_run_start"),
      quiet_hours_start: s(fd, "quiet_hours_start"),
      quiet_hours_end: s(fd, "quiet_hours_end"),
      require_guardian_accounts: on(fd, "require_guardian_accounts"),
      trail_retention_days: n(fd, "trail_retention_days") ?? 30,
    })
    .eq("only_one", true);
  check(error, "save the settings");
  revalidatePath("/dashboard/settings");
}
