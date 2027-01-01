import { getTx } from "@/lib/lang";
import { body, driverDevice, fail, ok } from "@/lib/app/core";
import { runDetail, startRun, type Leg } from "@/lib/app/runs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/driver/runs  { route_id, leg }
 * Starts today's run of that leg (or returns it if it's already going). Going-home
 * legs start in "boarding" until the driver confirms who got on at school.
 */
export async function POST(req: Request) {
  const tx = await getTx();
  const dev = await driverDevice(req);
  if (!dev) return fail("unauthorized", tx("Este teléfono ya no está vinculado.", "This phone is no longer linked."));
  const b = await body<{ route_id?: string; leg?: Leg }>(req);
  if (!b.route_id || (b.leg !== "to_school" && b.leg !== "from_school")) return fail("invalid", tx("Falta la ruta.", "The route is missing."));
  const r = await startRun(dev, b.route_id, b.leg);
  if ("error" in r) {
    return r.error === "done"
      ? fail("not_allowed", tx("Este recorrido ya terminó hoy.", "This run already ended today."))
      : fail("not_allowed", tx("Esta ruta no está asignada a ti ni a tu bus.", "This route isn't assigned to you or your bus."));
  }
  return ok({ run: await runDetail(r.runId) });
}
