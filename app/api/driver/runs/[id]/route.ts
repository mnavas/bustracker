import { body, db, driverDevice, fail, ok, validPoint, wkt } from "@/lib/app/core";
import { alert } from "@/lib/app/notify";
import { board, endRun, ingest, ownRun, runDetail, stopAction, type Fix, type Leg } from "@/lib/app/runs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function load(req: Request, ctx: Ctx) {
  const dev = await driverDevice(req);
  if (!dev) return { error: fail("unauthorized", "Este teléfono ya no está vinculado.") };
  const own = await ownRun(dev, (await ctx.params).id);
  if (!own) return { error: fail("not_found", "Este recorrido no es tuyo o ya no es de hoy.") };
  return { dev, ...own };
}

/** GET /api/driver/runs/:id — the run with its stops (only this run's children). */
export async function GET(req: Request, ctx: Ctx) {
  const l = await load(req, ctx);
  if ("error" in l) return l.error;
  return ok({ run: await runDetail(l.run.id) });
}

const INCIDENTS = ["breakdown", "accident", "traffic_delay", "road_closure", "medical", "other"];
const INCIDENT_TEXT: Record<string, string> = {
  breakdown: "El bus tuvo una avería", accident: "El bus tuvo un percance", traffic_delay: "El bus va con retraso por tráfico",
  road_closure: "El bus toma otro camino por un cierre de vía", medical: "Hubo una situación médica en el bus", other: "Aviso del bus",
};

/**
 * POST /api/driver/runs/:id  { action, ... }
 *   positions { points: [{ lat, lng, at, speed?, heading? }] }   → stop statuses
 *   board     { present: [student_id] }                           (going-home muster)
 *   stop      { student_id, do: "no_show" | "skip" | "done" | "undo" }
 *   incident  { kind, note?, lat?, lng? }
 *   end
 * Every answer carries the updated run, so the phone just redraws.
 */
export async function POST(req: Request, ctx: Ctx) {
  const l = await load(req, ctx);
  if ("error" in l) return l.error;
  const { run, company: c } = l;
  const b = await body<Record<string, unknown>>(req);
  const leg = run.leg as Leg;
  const live = run.status === "active" || run.status === "boarding";

  switch (b.action) {
    case "positions": {
      if (!live) return ok({ run: await runDetail(run.id), changed: [] });
      const pts = (Array.isArray(b.points) ? b.points : []) as Fix[];
      const clean = pts.filter((p) => validPoint(p?.lat, p?.lng)).map((p) => ({ ...p, at: Number(p.at) || Date.now() }));
      const { changed } = await ingest(run, clean, c);
      return ok({ run: await runDetail(run.id), changed, accepted: clean.length });
    }
    case "board": {
      if (run.status !== "boarding") return ok({ run: await runDetail(run.id) });
      const present = (Array.isArray(b.present) ? b.present : []).map(String);
      const { data: r } = await db().from("route").select("name").eq("id", run.route_id).single();
      await board(run.id, present, c.timezone, r?.name ?? "");
      return ok({ run: await runDetail(run.id) });
    }
    case "stop": {
      if (!live) return fail("not_allowed", "Este recorrido ya terminó.");
      const done = await stopAction(run.id, leg, String(b.student_id ?? ""), String(b.do ?? ""), c.timezone);
      if (!done) return fail("invalid", "No encontramos a ese estudiante en este recorrido.");
      return ok({ run: await runDetail(run.id) });
    }
    case "incident": {
      const kind = INCIDENTS.includes(String(b.kind)) ? String(b.kind) : "other";
      const note = typeof b.note === "string" ? b.note.trim().slice(0, 500) : null;
      await db().from("incident").insert({
        run_id: run.id, driver_id: l.dev.driver_id, kind, note: note || null,
        geog: validPoint(b.lat, b.lng) ? wkt({ lat: b.lat as number, lng: b.lng as number }) : null,
      });
      // Parents of the children still on this run hear about it.
      const { data: kids } = await db().from("run_stop").select("student_id, status").eq("run_id", run.id);
      const affected = (kids ?? []).filter((k) => ["pending", "approaching", "onboard"].includes(k.status)).map((k) => k.student_id);
      await alert(kind === "traffic_delay" || kind === "road_closure" ? "run_delayed" : "incident", {
        runId: run.id, studentIds: affected,
        text: () => ({ title: INCIDENT_TEXT[kind], body: note ? `Nota del conductor: ${note}` : "La empresa está al tanto. Te avisamos de cualquier cambio." }),
      });
      return ok({ run: await runDetail(run.id) });
    }
    case "end": {
      if (live) await endRun(run, l.dev.driver_id, c);
      return ok({ run: await runDetail(run.id) });
    }
  }
  return fail("invalid", "Acción desconocida.");
}
