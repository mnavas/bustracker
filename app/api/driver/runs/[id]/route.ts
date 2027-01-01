import { getTx } from "@/lib/lang";
import { body, db, driverDevice, fail, ok, validPoint } from "@/lib/app/core";
import { reportIncident } from "@/lib/app/incidents";
import { board, endRun, ingest, ownRun, runDetail, stopAction, type Fix, type Leg } from "@/lib/app/runs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function load(req: Request, ctx: Ctx) {
  const tx = await getTx();
  const dev = await driverDevice(req);
  if (!dev) return { error: fail("unauthorized", tx("Este teléfono ya no está vinculado.", "This phone is no longer linked.")) };
  const own = await ownRun(dev, (await ctx.params).id);
  if (!own) return { error: fail("not_found", tx("Este recorrido no es tuyo o ya no es de hoy.", "This run isn't yours, or it isn't from today.")) };
  return { dev, ...own };
}

/** GET /api/driver/runs/:id — the run with its stops (only this run's children). */
export async function GET(req: Request, ctx: Ctx) {
  const l = await load(req, ctx);
  if ("error" in l) return l.error;
  return ok({ run: await runDetail(l.run.id) });
}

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
  const tx = await getTx();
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
      if (!live) return fail("not_allowed", tx("Este recorrido ya terminó.", "This run already ended."));
      const done = await stopAction(run.id, leg, String(b.student_id ?? ""), String(b.do ?? ""), c.timezone, "driver", b.at);
      if (!done) return fail("invalid", tx("No encontramos a ese estudiante en este recorrido.", "We couldn't find that student on this run."));
      return ok({ run: await runDetail(run.id) });
    }
    case "incident": {
      await reportIncident(run.id, l.dev.driver_id, String(b.kind), b.note, validPoint(b.lat, b.lng) ? { lat: b.lat as number, lng: b.lng as number } : null);
      return ok({ run: await runDetail(run.id) });
    }
    case "end": {
      if (live) await endRun(run, l.dev.driver_id, c);
      return ok({ run: await runDetail(run.id) });
    }
  }
  return fail("invalid", tx("Acción desconocida.", "Unknown action."));
}
