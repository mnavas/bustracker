"use server";

/* Admin actions for the dashboard. Every one checks for a signed-in admin first,
   then writes with the server's service key. Errors throw: the dashboard's error
   page shows them in plain words with a "Try again" button. */

import { officeTx } from "@/lib/lang";
import type { Tx } from "@/lib/i18n";
import QRCode from "qrcode";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { LANG_COOKIE, isLang } from "@/lib/i18n";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth";
import { APP_URL, shortCode } from "@/lib/app/core";
import { mailReady } from "@/lib/app/accounts";
import { addDays, day } from "@/lib/reports";
import { blocked, parseRoster, sameName } from "@/lib/roster";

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

function check(tx: Tx, error: { message: string } | null, what: string) {
  if (error) throw new Error(tx(`No se pudo ${what}: ${error.message}`, `It couldn't ${what}: ${error.message}`));
}

// ── Schools ────────────────────────────────────────────────────────────────

export async function saveSchool(fd: FormData) {
  const tx = await officeTx();
  await requireUser();
  const supa = createAdminClient();
  const id = s(fd, "id");
  const row = { name: s(fd, "name") ?? tx("Colegio", "School"), address: s(fd, "address"), contact: s(fd, "contact"), geog: point(fd, "loc") };
  const { error } = id ? await supa.from("school").update(row).eq("id", id) : await supa.from("school").insert(row);
  check(tx, error, tx("guardar el colegio", "save the school"));
  revalidatePath("/dashboard/schools");
}

// ── Buses, drivers, monitors ───────────────────────────────────────────────

export async function createBus(fd: FormData) {
  const tx = await officeTx();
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
  check(tx, error, tx("agregar el bus", "add the bus"));
  revalidatePath("/dashboard/fleet");
}

export async function setBusDriver(fd: FormData) {
  const tx = await officeTx();
  await requireUser();
  const id = s(fd, "id");
  if (!id) return;
  const { error } = await createAdminClient().from("bus").update({ current_driver_id: s(fd, "driver_id") }).eq("id", id);
  check(tx, error, tx("cambiar el conductor", "change the driver"));
  revalidatePath("/dashboard/fleet");
}

export async function createPerson(fd: FormData) {
  const tx = await officeTx();
  await requireUser();
  const kind = s(fd, "kind") === "monitor" ? "monitor" : "driver";
  const name = s(fd, "name");
  if (!name) return;
  const row: Record<string, string | null> = kind === "driver"
    ? { name, licence_no: s(fd, "licence_no"), phone: s(fd, "phone") }
    : { name, phone: s(fd, "phone") };
  const { error } = await createAdminClient().from(kind).insert(row);
  check(tx, error, tx("agregar a la persona", "add the person"));
  revalidatePath("/dashboard/fleet");
}

/** Suspend or reactivate a bus, driver or monitor. */
export async function toggleStatus(fd: FormData) {
  const tx = await officeTx();
  await requireUser();
  const table = s(fd, "table");
  const id = s(fd, "id");
  if (!id || !table || !["bus", "driver", "monitor"].includes(table)) return;
  const next = s(fd, "status") === "active" ? "suspended" : "active";
  const { error } = await createAdminClient().from(table).update({ status: next }).eq("id", id);
  check(tx, error, tx("cambiar el estado", "change the status"));
  revalidatePath("/dashboard/fleet");
}

// ── Students & guardians ───────────────────────────────────────────────────

export async function saveStudent(fd: FormData) {
  const tx = await officeTx();
  await requireUser();
  const supa = createAdminClient();
  const id = s(fd, "id");
  const row = {
    name: s(fd, "name") ?? tx("Sin nombre", "No name"),
    school_id: s(fd, "school_id"),
    grade: s(fd, "grade"),
    classroom: s(fd, "classroom"),
    home_address: s(fd, "home_address"),
    home_geog: point(fd, "home"),
    care_notes: s(fd, "care_notes"),
  };
  if (id) {
    const { error } = await supa.from("student").update(row).eq("id", id);
    check(tx, error, tx("guardar los datos", "save the details"));
    revalidatePath(`/dashboard/students/${id}`);
    revalidatePath("/dashboard/students");
    return;
  }
  const { data, error } = await supa.from("student").insert({ ...row, enrolled_at: new Date().toISOString().slice(0, 10) }).select("id").single();
  check(tx, error, tx("agregar al estudiante", "add the student"));
  revalidatePath("/dashboard/students");
  redirect(`/dashboard/students/${data!.id}?new=1`);
}

export async function setStudentActive(fd: FormData) {
  const tx = await officeTx();
  await requireUser();
  const id = s(fd, "id");
  if (!id) return;
  const active = s(fd, "active") === "1";
  const today = new Date().toISOString().slice(0, 10);
  const { error } = await createAdminClient()
    .from("student")
    .update(active ? { status: "active", unenrolled_at: null } : { status: "inactive", unenrolled_at: today })
    .eq("id", id);
  check(tx, error, tx("cambiar el estado", "change the status"));
  revalidatePath(`/dashboard/students/${id}`);
  revalidatePath("/dashboard/students");
}

export async function addGuardian(fd: FormData) {
  const tx = await officeTx();
  await requireUser();
  const supa = createAdminClient();
  const studentId = s(fd, "student_id");
  const name = s(fd, "name");
  if (!studentId || !name) return;
  const relationship = s(fd, "relationship");
  const email = s(fd, "email")?.toLowerCase() ?? null;
  // The same parent under a second child: reuse them (one account, one app login).
  const { data: same } = email
    ? await supa.from("guardian").select("id").ilike("email", email).order("created_at").limit(1).maybeSingle()
    : { data: null };
  const { data: g, error } = same
    ? { data: same, error: null }
    : await supa.from("guardian").insert({ name, phone: s(fd, "phone"), email, relationship }).select("id").single();
  check(tx, error, tx("agregar al familiar", "add the family member"));
  const { data: linked } = await supa.from("student_guardian").select("guardian_id").eq("student_id", studentId).eq("guardian_id", g!.id).maybeSingle();
  if (linked) return;
  const { count } = await supa.from("student_guardian").select("*", { count: "exact", head: true }).eq("student_id", studentId);
  const { error: e2 } = await supa.from("student_guardian").insert({
    student_id: studentId,
    guardian_id: g!.id,
    relationship,
    is_primary: (count ?? 0) === 0,
    notify: true,
    can_authorize_pickup: on(fd, "can_authorize_pickup"),
  });
  check(tx, e2, tx("vincular al familiar", "link the family member"));
  revalidatePath(`/dashboard/students/${studentId}`);
}

export async function updateGuardianLink(fd: FormData) {
  const tx = await officeTx();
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
  check(tx, error, tx("cambiar al familiar", "change the family member"));
  revalidatePath(`/dashboard/students/${studentId}`);
}

export async function removeGuardian(fd: FormData) {
  const tx = await officeTx();
  await requireUser();
  const studentId = s(fd, "student_id"), guardianId = s(fd, "guardian_id");
  if (!studentId || !guardianId) return;
  const supa = createAdminClient();
  const { error } = await supa.from("student_guardian").delete().eq("student_id", studentId).eq("guardian_id", guardianId);
  check(tx, error, tx("quitar al familiar", "remove the family member"));
  // A guardian with no children left and no app account is just a leftover: tidy it up.
  const { count } = await supa.from("student_guardian").select("*", { count: "exact", head: true }).eq("guardian_id", guardianId);
  if ((count ?? 0) === 0) await supa.from("guardian").delete().eq("id", guardianId).is("auth_user_id", null);
  revalidatePath(`/dashboard/students/${studentId}`);
}

// ── Routes ─────────────────────────────────────────────────────────────────

export async function saveRoute(fd: FormData) {
  const tx = await officeTx();
  await requireUser();
  const supa = createAdminClient();
  const id = s(fd, "id");
  const direction = s(fd, "direction");
  const row = {
    name: s(fd, "name") ?? tx("Ruta", "Route"),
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
    check(tx, error, tx("guardar la ruta", "save the route"));
  } else {
    const { data, error } = await supa.from("route").insert({ direction: "round", ...row }).select("id").single();
    check(tx, error, tx("crear la ruta", "create the route"));
    routeId = data!.id;
  }
  const { data: sched } = await supa.from("route_schedule").select("id").eq("route_id", routeId!).limit(1).maybeSingle();
  const { error: e2 } = sched
    ? await supa.from("route_schedule").update(schedule).eq("id", sched.id)
    : await supa.from("route_schedule").insert({ route_id: routeId, ...schedule });
  check(tx, e2, tx("guardar el horario", "save the schedule"));
  revalidatePath("/dashboard/routes");
  if (id) {
    revalidatePath(`/dashboard/routes/${id}`);
    return;
  }
  redirect(`/dashboard/routes/${routeId}?new=1`);
}

export async function setRouteActive(fd: FormData) {
  const tx = await officeTx();
  await requireUser();
  const id = s(fd, "id");
  if (!id) return;
  const { error } = await createAdminClient().from("route").update({ active: s(fd, "active") === "1" }).eq("id", id);
  check(tx, error, tx("cambiar la ruta", "change the route"));
  revalidatePath("/dashboard/routes");
  revalidatePath(`/dashboard/routes/${id}`);
}

/** Put a student on a route, on one leg or (for round routes) both, on the chosen days. */
export async function addRouteStop(fd: FormData) {
  const tx = await officeTx();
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
    check(tx, error, tx("agregar al estudiante a la ruta", "add the student to the route"));
  }
  revalidatePath(`/dashboard/routes/${routeId}`);
  revalidatePath(`/dashboard/students/${studentId}`);
}

export async function removeRouteStop(fd: FormData) {
  const tx = await officeTx();
  await requireUser();
  const id = s(fd, "id"), routeId = s(fd, "route_id");
  if (!id) return;
  const { error } = await createAdminClient().from("route_stop").delete().eq("id", id);
  check(tx, error, tx("quitar la parada", "remove the stop"));
  revalidatePath(`/dashboard/routes/${routeId}`);
}

export async function setStopDays(fd: FormData) {
  const tx = await officeTx();
  await requireUser();
  const id = s(fd, "id"), routeId = s(fd, "route_id");
  if (!id) return;
  const dow = days(fd);
  const { error } = await createAdminClient().from("route_stop").update({ days_of_week: dow.length ? dow : [1, 2, 3, 4, 5] }).eq("id", id);
  check(tx, error, tx("cambiar los días", "change the days"));
  revalidatePath(`/dashboard/routes/${routeId}`);
}

/** Move a stop one place earlier or later in its leg (renumbers the leg 1..n). */
export async function moveRouteStop(fd: FormData) {
  const tx = await officeTx();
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
    check(tx, error, tx("ordenar las paradas", "order the stops"));
  }
  revalidatePath(`/dashboard/routes/${routeId}`);
}

// ── Company settings ───────────────────────────────────────────────────────

export async function updateCompany(fd: FormData) {
  const tx = await officeTx();
  await requireUser();
  const { error } = await createAdminClient()
    .from("company")
    .update({
      name: s(fd, "name") ?? tx("Mi empresa de transporte", "My transport company"),
      contact: s(fd, "contact"),
      language: isLang(s(fd, "language")) ? s(fd, "language") : "es",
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
      trail_retention_days: n(fd, "trail_retention_days") ?? 30,
    })
    .eq("only_one", true);
  check(tx, error, tx("guardar los ajustes", "save the settings"));
  // Whoever saves it reads it: their own earlier choice in this browser gives way
  (await cookies()).delete(LANG_COOKIE);
  revalidatePath("/dashboard", "layout");
}

// ── Phones: driver pairing, parent invites ─────────────────────────────────

export interface CodeResult { code: string; expiresAt: string; qrDataUrl: string; link: string; server: string; company: string; emailed?: boolean; email?: string | null }

async function companyName() {
  const { data } = await createAdminClient().from("company").select("name").limit(1).maybeSingle();
  return data?.name ?? "BusTracker";
}

/** A one-time code (15 min) that links a driver's phone, and its QR. */
export async function makeDriverCode(driverId: string, busId: string | null): Promise<CodeResult> {
  const tx = await officeTx();
  await requireUser();
  const supa = createAdminClient();
  const code = shortCode();
  const { data, error } = await supa.from("pairing_code").insert({ code, driver_id: driverId, bus_id: busId || null }).select("expires_at").single();
  check(tx, error, tx("crear el código", "make the code"));
  const link = `${APP_URL}/conductor?code=${code}`;
  return { code, expiresAt: data!.expires_at, link, server: APP_URL, company: await companyName(), qrDataUrl: await QRCode.toDataURL(link, { width: 320, margin: 1 }) };
}

/** A one-time code (15 min) that opens the companion's list on a phone, in the browser. */
export async function makeCompanionCode(monitorId: string): Promise<CodeResult> {
  const tx = await officeTx();
  await requireUser();
  const code = shortCode();
  const { data, error } = await createAdminClient().from("pairing_code").insert({ code, monitor_id: monitorId }).select("expires_at").single();
  check(tx, error, tx("crear el código", "make the code"));
  const link = `${APP_URL}/acompanante?code=${code}`;
  return { code, expiresAt: data!.expires_at, link, server: APP_URL, company: await companyName(), qrDataUrl: await QRCode.toDataURL(link, { width: 320, margin: 1 }) };
}

/** Invite a parent (14 days): the link opens sign-up in a browser or the parent app. Emails it when the server can. */
export async function inviteGuardian(guardianId: string, sendEmail: boolean): Promise<CodeResult> {
  const tx = await officeTx();
  await requireUser();
  const supa = createAdminClient();
  const { data: g } = await supa.from("guardian").select("name, email").eq("id", guardianId).single();
  if (!g?.email) throw new Error(tx("Primero agrega el correo de este familiar.", "Add this family member's email first."));
  await supa.from("guardian_invite").update({ expires_at: new Date().toISOString() }).eq("guardian_id", guardianId).is("used_at", null);
  const code = shortCode();
  const { data, error } = await supa.from("guardian_invite").insert({ guardian_id: guardianId, code }).select("expires_at").single();
  check(tx, error, tx("crear la invitación", "make the invitation"));
  const link = `${APP_URL}/familia?code=${code}`;
  const company = await companyName();
  let emailed = false;
  if (sendEmail && mailReady()) {
    try {
      const nodemailer = (await import("nodemailer")).default;
      const port = Number(process.env.SMTP_PORT || 587);
      const t = nodemailer.createTransport({ host: process.env.SMTP_HOST, port, secure: port === 465, auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined });
      await t.sendMail({
        from: `"${process.env.SMTP_SENDER_NAME || company}" <${process.env.SMTP_ADMIN_EMAIL || process.env.SMTP_USER || "no-reply@bustracker.local"}>`,
        to: g.email,
        subject: tx(`${company}: sigue el bus escolar de tus hijos`, `${company}: follow your children's school bus`),
        text: tx(`Hola, ${g.name.split(" ")[0]}.\n\n${company} te invita a seguir el bus escolar: dónde está, cuándo llega a casa y avisos al subir y bajar.\n\nAbre este enlace para crear tu cuenta:\n${link}\n\nO en la app BusTracker Familia, escribe el código ${code}.\nLa invitación vale 14 días.`, `Hello, ${g.name.split(" ")[0]}.\n\n${company} invites you to follow the school bus: where it is, when it gets home, and alerts when your children get on and off.\n\nOpen this link to create your account:\n${link}\n\nOr in the BusTracker Familia app, type the code ${code}.\nThe invitation is valid for 14 days.`),
      });
      emailed = true;
    } catch {
      emailed = false;
    }
  }
  revalidatePath("/dashboard/students", "layout");
  return { code, expiresAt: data!.expires_at, link, server: APP_URL, company, emailed, email: g.email, qrDataUrl: await QRCode.toDataURL(link, { width: 320, margin: 1 }) };
}

/** Sign a phone out for good (lost phone, driver left). */
export async function revokeDevice(fd: FormData) {
  const tx = await officeTx();
  await requireUser();
  const id = s(fd, "id");
  if (!id) return;
  const { error } = await createAdminClient().from("device").update({ revoked: true }).eq("id", id);
  check(tx, error, tx("cerrar la sesión", "sign out"));
  revalidatePath("/dashboard/fleet");
  revalidatePath("/dashboard/students", "layout");
}

/** Take a parent's app access away: every phone signed out, pending invites cancelled. */
export async function revokeGuardianAccess(fd: FormData) {
  await requireUser();
  const id = s(fd, "guardian_id"), studentId = s(fd, "student_id");
  if (!id) return;
  const supa = createAdminClient();
  await supa.from("device").update({ revoked: true }).eq("guardian_id", id);
  await supa.from("guardian_invite").update({ expires_at: new Date().toISOString() }).eq("guardian_id", id).is("used_at", null);
  if (studentId) revalidatePath(`/dashboard/students/${studentId}`);
}

// ── The day: notices, reopening a run ──────────────────────────────────────

/** The office called, it's settled. Kept in the record with the time. */
export async function resolveIncident(fd: FormData) {
  const tx = await officeTx();
  await requireUser();
  const id = s(fd, "id");
  if (!id) return;
  const { error } = await createAdminClient().from("incident").update({ resolved_at: new Date().toISOString() }).eq("id", id);
  check(tx, error, tx("marcar como resuelto", "mark it as settled"));
  revalidatePath("/dashboard/runs");
}

/** "Terminar" pressed by mistake: today's run goes on where it was. */
export async function reopenRun(fd: FormData) {
  const tx = await officeTx();
  await requireUser();
  const id = s(fd, "id");
  if (!id) return;
  const { error } = await createAdminClient().from("run").update({ status: "active", ended_at: null, auto_closed: false }).eq("id", id).eq("status", "completed");
  check(tx, error, tx("reabrir el recorrido", "reopen the run"));
  revalidatePath("/dashboard/runs");
}

// ── Days without service ───────────────────────────────────────────────────

export async function addNoService(fd: FormData) {
  const tx = await officeTx();
  await requireUser();
  const from = day(s(fd, "from")), to = day(s(fd, "to")) ?? from;
  if (!from || !to) throw new Error(tx("No se pudo guardar: falta la fecha.", "It couldn't be saved: the date is missing."));
  if (to < from) throw new Error(tx("No se pudo guardar: la fecha final es anterior a la primera.", "It couldn't be saved: the end date is before the first one."));
  const dates: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) dates.push(d);
  if (dates.length > 120) throw new Error(tx("No se pudo guardar: son más de 120 días seguidos.", "It couldn't be saved: that's more than 120 days in a row."));
  const school = s(fd, "school_id"), reason = s(fd, "reason")?.slice(0, 80) ?? null;
  const supa = createAdminClient();
  // One entry per day and school: saving again changes the reason
  const old = supa.from("school_calendar").delete().in("service_date", dates);
  const { error } = await (school ? old.eq("school_id", school) : old.is("school_id", null));
  check(tx, error, tx("guardar los días", "save the days"));
  const { error: e2 } = await supa.from("school_calendar").insert(dates.map((d) => ({ school_id: school, service_date: d, is_service: false, reason })));
  check(tx, e2, tx("guardar los días", "save the days"));
  revalidatePath("/dashboard/calendar");
}

export async function removeNoService(fd: FormData) {
  const tx = await officeTx();
  await requireUser();
  const ids = fd.getAll("id").map(String).filter(Boolean);
  if (!ids.length) return;
  const { error } = await createAdminClient().from("school_calendar").delete().in("id", ids);
  check(tx, error, tx("quitar los días", "remove the days"));
  revalidatePath("/dashboard/calendar");
}

// ── A list from Excel ──────────────────────────────────────────────────────

export interface ImportResult { added: number; guardians: number; skipped: string[]; noPin: number; error?: string }

/** Reads the pasted list again on the server and adds the children who aren't there yet. */
export async function importRoster(text: string, schoolId: string): Promise<ImportResult> {
  const tx = await officeTx();
  await requireUser();
  const out: ImportResult = { added: 0, guardians: 0, skipped: [], noPin: 0 };
  const { rows, error } = parseRoster(tx, String(text).slice(0, 500_000));
  if (error) return { ...out, error };
  const supa = createAdminClient();
  const { data: school } = await supa.from("school").select("id").eq("id", schoolId).maybeSingle();
  if (!school) return { ...out, error: tx("Elige el colegio de esta lista.", "Choose the school for this list.") };
  const { data: have } = await supa.from("student").select("name").eq("school_id", schoolId);
  const { data: gs } = await supa.from("guardian").select("id, email").not("email", "is", null);
  const byEmail = new Map((gs ?? []).map((g) => [g.email!.toLowerCase(), g.id as string]));
  for (const r of rows) {
    if (blocked(r)) { out.skipped.push(`${tx("Fila", "Row")} ${r.line}: ${r.problems[0]}`); continue; }
    if ((have ?? []).some((x) => sameName(x.name, r.student))) { out.skipped.push(`${r.student}: ${tx("ya está en este colegio", "already at this school")}`); continue; }
    const { data: st, error: e } = await supa.from("student").insert({
      name: r.student, school_id: schoolId, grade: r.grade?.slice(0, 40), home_address: r.address?.slice(0, 200), care_notes: r.care?.slice(0, 500),
      home_geog: r.lat != null ? `SRID=4326;POINT(${r.lng} ${r.lat})` : null, enrolled_at: new Date().toISOString().slice(0, 10),
    }).select("id").single();
    if (e || !st) { out.skipped.push(`${r.student}: ${tx("no se pudo guardar", "couldn't be saved")}`); continue; }
    out.added++;
    if (r.lat == null) out.noPin++;
    if (!r.guardian) continue;
    // The same email is the same parent: brothers and sisters share one account
    let gid = r.email ? byEmail.get(r.email) : undefined;
    if (!gid) {
      const { data: g } = await supa.from("guardian").insert({ name: r.guardian.slice(0, 120), phone: r.phone?.slice(0, 40), email: r.email }).select("id").single();
      gid = g?.id;
      if (gid) { out.guardians++; if (r.email) byEmail.set(r.email, gid); }
    }
    if (gid) await supa.from("student_guardian").insert({ student_id: st.id, guardian_id: gid, is_primary: true, notify: true });
    else out.skipped.push(`${r.student}: ${tx("entró sin su representante", "added without their guardian")}`);
  }
  revalidatePath("/dashboard/students");
  return out;
}
