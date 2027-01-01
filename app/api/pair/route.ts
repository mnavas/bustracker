import { getTx } from "@/lib/lang";
import { API_VERSION, body, company, db, fail, issueDevice, normalizeCode, ok } from "@/lib/app/core";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/pair  { code: "K7Q2-M9XD", device?: "Pixel 7" }
 * Links a driver's phone with the one-time code from the dashboard (Fleet → Drivers).
 * → { app, apiVersion, token, company, driver: { name }, bus: { plate } | null }
 */
export async function POST(req: Request) {
  const tx = await getTx();
  const b = await body<{ code?: string; pairing_token?: string; device?: string }>(req);
  const code = normalizeCode(b.code ?? b.pairing_token);
  if (!code) return fail("invalid", tx("El código tiene 8 letras y números, como K7Q2-M9XD.", "The code has 8 letters and numbers, like K7Q2-M9XD."));
  const supa = db();
  const { data: pc } = await supa.from("pairing_code").select("id, driver_id, monitor_id, bus_id, expires_at, used_at").eq("code", code).maybeSingle();
  if (!pc || pc.used_at || new Date(pc.expires_at).getTime() < Date.now()) {
    return fail("expired", tx("Ese código no sirve o ya venció. Pide uno nuevo en la oficina.", "That code doesn't work or has expired. Ask the office for a new one."));
  }
  if (!pc.driver_id) return fail("not_allowed", tx("Este código es de un acompañante: se abre en el navegador, no en la app del conductor.", "This code is for a companion: it opens in the browser, not in the driver's app."));
  const { data: driver } = await supa.from("driver").select("name, status").eq("id", pc.driver_id).single();
  if (!driver || driver.status !== "active") return fail("not_allowed", tx("Este conductor está suspendido. Habla con la oficina.", "This driver is suspended. Talk to the office."));
  // The update decides who used it: two phones with the same code can't both get in.
  const { data: took } = await supa.from("pairing_code").update({ used_at: new Date().toISOString() }).eq("id", pc.id).is("used_at", null).select("id");
  if (!took?.length) return fail("expired", tx("Ese código ya se usó. Pide uno nuevo en la oficina.", "That code was already used. Ask the office for a new one."));
  // One phone per driver: a new phone replaces the old one.
  await supa.from("device").update({ revoked: true }).eq("kind", "driver").eq("driver_id", pc.driver_id).eq("revoked", false);
  const { token, deviceId } = await issueDevice({ kind: "driver", driver_id: pc.driver_id, bus_id: pc.bus_id, label: b.device?.slice(0, 60) ?? null });
  await supa.from("pairing_code").update({ used_by_device: deviceId }).eq("id", pc.id);
  const { data: bus } = pc.bus_id ? await supa.from("bus").select("plate").eq("id", pc.bus_id).maybeSingle() : { data: null };
  const c = await company();
  return ok({ app: "bustracker", apiVersion: API_VERSION, token, company: c.name, driver: { name: driver.name }, bus: bus ? { plate: bus.plate } : null });
}
