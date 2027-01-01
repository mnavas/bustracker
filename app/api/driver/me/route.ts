import { getTx } from "@/lib/lang";
import { API_VERSION, company, db, driverDevice, fail, ok } from "@/lib/app/core";
import { today } from "@/lib/app/runs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/driver/me — who this phone is, the company's settings it needs, and today's runs. */
export async function GET(req: Request) {
  const tx = await getTx();
  const dev = await driverDevice(req);
  if (!dev) return fail("unauthorized", tx("Este teléfono ya no está vinculado.", "This phone is no longer linked."));
  const supa = db();
  const [c, { data: driver }, { data: bus }, day] = await Promise.all([
    company(),
    supa.from("driver").select("name, phone").eq("id", dev.driver_id).single(),
    dev.bus_id ? supa.from("bus").select("plate, make, model, color").eq("id", dev.bus_id).maybeSingle() : Promise.resolve({ data: null }),
    today(dev),
  ]);
  return ok({
    app: "bustracker", apiVersion: API_VERSION,
    company: { name: c.name, contact: c.contact, timezone: c.timezone },
    settings: { arrival_radius_m: c.arrival_radius_m, position_stale_s: c.position_stale_s },
    driver: { name: driver?.name ?? "" }, bus,
    date: day.date, runs: day.runs,
  });
}
