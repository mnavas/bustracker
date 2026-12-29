import { API_VERSION, body, company, db, fail, issueDevice, localNow, monitorDevice, normalizeCode, ok, validPoint } from "@/lib/app/core";
import { board, dayRuns, endRun, monitorRoutes, runDetail, startAsMonitor, stopAction, type Leg } from "@/lib/app/runs";
import { reportIncident } from "@/lib/app/incidents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
 * The companion's page (/acompanante): the adult who rides with the children checks
 * each one on and off. No position is ever taken from this phone.
 *
 *   POST pair { code }                                   one-time code from the dashboard
 *   GET  me                                              who, company, today's runs
 *   GET  run?id=                                         the list of a run they ride on, today
 *   POST start { route_id, leg }                         today's run, when the driver hasn't started it
 *   POST end { run_id }                                  after the empty-bus check on the page
 *   POST mark { run_id, student_id, do, at? }            board | done | no_show | undo
 *   POST board { run_id, present: [student_id] }         everyone is on: the bus can leave the school
 *   POST incident { run_id, kind, note? }                POST logout
 */
type Ctx = { params: Promise<{ action: string }> };

async function ownRun(monitorId: string, runId: string) {
  if (!runId) return null;
  const c = await company();
  const { data: run } = await db().from("run").select("id, route_id, bus_id, leg, status, service_date, driver_id").eq("id", runId).maybeSingle();
  if (!run || run.service_date !== localNow(c.timezone).date) return null;
  const route = (await monitorRoutes(monitorId)).find((r) => r.id === run.route_id);
  return route ? { run, route, c } : null;
}

export async function GET(req: Request, ctx: Ctx) {
  const { action } = await ctx.params;
  const dev = await monitorDevice(req);
  if (!dev) return fail("unauthorized", "Este teléfono ya no está vinculado. Pide un código nuevo en la oficina.");
  if (action === "me") {
    const [c, { data: m }, day] = await Promise.all([
      company(), db().from("monitor").select("name").eq("id", dev.monitor_id).single(), monitorRoutes(dev.monitor_id).then(dayRuns),
    ]);
    return ok({ app: "bustracker", apiVersion: API_VERSION, company: { name: c.name, contact: c.contact }, name: m?.name ?? "", date: day.date, runs: day.runs });
  }
  if (action === "run") {
    const own = await ownRun(dev.monitor_id, new URL(req.url).searchParams.get("id") ?? "");
    return own ? ok({ run: await runDetail(own.run.id) }) : fail("not_found", "Este recorrido no es tuyo o ya no es de hoy.");
  }
  return fail("not_found", "No existe.");
}

export async function POST(req: Request, ctx: Ctx) {
  const { action } = await ctx.params;
  const b = await body<Record<string, unknown>>(req);
  const str = (k: string) => (typeof b[k] === "string" ? (b[k] as string).trim() : "");

  if (action === "pair") {
    const code = normalizeCode(b.code);
    if (!code) return fail("invalid", "El código tiene 8 letras y números, como K7Q2-M9XD.");
    const { data: pc } = await db().from("pairing_code").select("id, monitor_id, expires_at, used_at").eq("code", code).maybeSingle();
    if (!pc?.monitor_id || pc.used_at || new Date(pc.expires_at).getTime() < Date.now()) return fail("expired", "Ese código no sirve o ya venció. Pide uno nuevo en la oficina.");
    const { data: m } = await db().from("monitor").select("name, status").eq("id", pc.monitor_id).single();
    if (m?.status !== "active") return fail("not_allowed", "Esta persona está suspendida. Habla con la oficina.");
    // The update decides who used it: two phones with the same code can't both get in.
    const { data: took } = await db().from("pairing_code").update({ used_at: new Date().toISOString() }).eq("id", pc.id).is("used_at", null).select("id");
    if (!took?.length) return fail("expired", "Ese código ya se usó. Pide uno nuevo en la oficina.");
    await db().from("device").update({ revoked: true }).eq("kind", "monitor").eq("monitor_id", pc.monitor_id).eq("revoked", false);
    const { token } = await issueDevice({ kind: "monitor", monitor_id: pc.monitor_id, label: "Navegador" });
    return ok({ token, name: m.name });
  }

  const dev = await monitorDevice(req);
  if (!dev) return fail("unauthorized", "Este teléfono ya no está vinculado. Pide un código nuevo en la oficina.");
  if (action === "logout") {
    await db().from("device").update({ revoked: true }).eq("id", dev.id);
    return ok({ ok: true });
  }
  if (action === "start") {
    const leg = str("leg");
    if (leg !== "to_school" && leg !== "from_school") return fail("invalid", "Falta el viaje.");
    const r = await startAsMonitor(dev.monitor_id, str("route_id"), leg);
    if ("error" in r) return fail("not_allowed", r.error === "done" ? "Este recorrido ya terminó hoy." : "No acompañas en esta ruta.");
    return ok({ run: await runDetail(r.runId) });
  }
  const own = await ownRun(dev.monitor_id, str("run_id"));
  if (!own) return fail("not_found", "Este recorrido no es tuyo o ya no es de hoy.");
  const { run, route, c } = own;
  const live = run.status === "active" || run.status === "boarding";

  switch (action) {
    case "mark": {
      const what = str("do");
      if (!["board", "done", "no_show", "undo"].includes(what)) return fail("invalid", "Acción desconocida.");
      // After the end, only putting right a delivery nobody confirmed.
      if (!live && !(run.status === "completed" && what === "done")) return fail("not_allowed", "El recorrido no está en marcha.");
      const done = await stopAction(run.id, run.leg as Leg, str("student_id"), what, c.timezone, "monitor", b.at);
      return done ? ok({ run: await runDetail(run.id) }) : fail("invalid", "No encontramos a ese estudiante en este recorrido.");
    }
    case "board":
      if (run.status === "boarding") await board(run.id, (Array.isArray(b.present) ? b.present : []).map(String), c.timezone, route.name, "monitor");
      return ok({ run: await runDetail(run.id) });
    case "end":
      if (live) await endRun(run, run.driver_id, c);
      return ok({ run: await runDetail(run.id) });
    case "incident":
      await reportIncident(run.id, run.driver_id, str("kind"), str("note"), validPoint(b.lat, b.lng) ? { lat: b.lat as number, lng: b.lng as number } : null);
      return ok({ run: await runDetail(run.id) });
  }
  return fail("not_found", "No existe.");
}
